import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationLink } from '../functions/notificationEvents.js';

test('parents land on the matching part of their child page', () => {
  assert.equal(notificationLink({ type: 'attendance', studentId: 'S12' }, 'PARENT'), '/parent/child?section=attendance');
  assert.equal(notificationLink({ type: 'dollars', studentId: 'S12' }, 'PARENT'), '/parent/child?section=dollars');
  assert.equal(notificationLink({ type: 'homework' }, 'PARENT'), '/parent/dashboard?tab=homework');
  assert.equal(notificationLink({ type: 'complaint' }, 'PARENT'), '/parent/complaints');
});

test('staff open the student, homework, chat and admin pages', () => {
  assert.equal(notificationLink({ type: 'attendance', studentId: 'S 12' }, 'TEACHER'), '/teacher/student-details?id=S%2012&section=attendance');
  assert.equal(notificationLink({ type: 'dollars', studentId: 7 }, 'ADMIN'), '/teacher/student-details?id=7&section=dollars');
  assert.equal(notificationLink({ type: 'attendance' }, 'TEACHER'), '/teacher/view-students');
  assert.equal(notificationLink({ type: 'homework' }, 'TEACHER'), '/teacher/homework');
  assert.equal(notificationLink({ type: 'chat' }, 'ADMIN'), '/teacher/messaging');
  assert.equal(notificationLink({ type: 'complaint' }, 'ADMIN'), '/admin/complaints');
  assert.equal(notificationLink({ type: 'teacher' }, 'ADMIN'), '/admin/verify-teachers');
});

test('unknown kinds fall back to the role dashboard', () => {
  assert.equal(notificationLink({ type: 'mystery' }, 'PARENT'), '/parent/dashboard');
  assert.equal(notificationLink({}, 'TEACHER'), '/teacher/dashboard');
});

test('absences use their own kind and still open attendance', async () => {
  const { activityChanges } = await import('../functions/notificationEvents.js');
  const [notice] = activityChanges({}, { absentDates: ['2026-11-22'] }, 'Gopi');
  assert.equal(notice.type, 'absent');
  assert.equal(notificationLink({ type: 'absent' }, 'PARENT'), '/parent/child?section=attendance');
});
