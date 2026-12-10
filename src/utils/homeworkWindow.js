// Homework is shown for one Sunday-to-Sunday week, then moves to Homework History.
// It stays visible until the first Sunday 10:00 AM (India time) that is at least a day
// after it was assigned, so work set on a Sunday (or the evening before) lasts the full week.
// Nothing is deleted: the history page reads the same records.
const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
export const HOMEWORK_DEADLINE_HOUR_IST = 10;

export function toDate(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'number' || typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof value.seconds === 'number') return new Date(value.seconds * 1000);
  return null;
}

export const homeworkAssignedAt = homework => toDate(homework?.createdAt);

export function homeworkExpiresAt(assignedAt) {
  const earliest = assignedAt.getTime() + DAY_MS;
  const ist = new Date(earliest + IST_OFFSET_MS);
  const daysToSunday = (7 - ist.getUTCDay()) % 7;
  let expiry = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + daysToSunday, HOMEWORK_DEADLINE_HOUR_IST) - IST_OFFSET_MS;
  if (expiry < earliest) expiry += 7 * DAY_MS;
  return new Date(expiry);
}

/** True while the homework belongs on the teacher, admin and parent pages. */
export function isHomeworkCurrent(homework, now = Date.now()) {
  const assigned = homeworkAssignedAt(homework);
  // A just-saved assignment has no server time yet; it is current.
  if (!assigned) return true;
  return now < homeworkExpiresAt(assigned).getTime();
}
