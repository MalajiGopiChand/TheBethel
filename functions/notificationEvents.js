export function attendanceMap(student = {}) {
  const result = {};
  for (const value of student.attendance || []) result[String(value).split('::')[0]] = 'present';
  for (const value of student.absentDates || []) result[String(value).split('::')[0]] = 'absent';
  for (const [date, record] of Object.entries(student.attendanceByDate || {})) {
    if (['present', 'absent'].includes(record?.status)) result[date] = record.status;
  }
  return result;
}
export function dollarTotal(student = {}) {
  // Mirrors legacy app behavior; a positive rewards sum takes precedence.
  const rewards = (student.rewards || []).reduce((sum, entry) => sum + (Number(entry.dollars) || 0), 0);
  return rewards > 0 ? rewards : Number(student.dollarPoints) || 0;
}
const prettyDate = date => {
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};
// Sunday School runs on India time, so "today" is judged in IST.
const todayIST = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const plural = (count, word) => `${count} ${word}${Math.abs(count) === 1 ? '' : 's'}`;
const rewardKey = reward => JSON.stringify([reward?.date ?? null, Number(reward?.dollars) || 0, reward?.reason || '', reward?.teacher || '']);

export function activityChanges(before = {}, after = {}, name = 'Your child') {
  const changes = [];
  const oldAttendance = attendanceMap(before), newAttendance = attendanceMap(after);
  const dates = [...new Set([...Object.keys(oldAttendance), ...Object.keys(newAttendance)])].filter(date => oldAttendance[date] !== newAttendance[date]).sort();
  if (dates.length) {
    const date = dates.at(-1);
    const status = newAttendance[date];
    const corrected = Boolean(oldAttendance[date]);
    const more = dates.length > 1 ? ` (+${plural(dates.length - 1, 'more date')} updated)` : '';
    const title = !status ? `Attendance removed · ${name}` : corrected ? `Attendance corrected · ${name}` : status === 'present' ? `${date === todayIST() ? 'Present today' : 'Marked present'} · ${name}` : `${date === todayIST() ? 'Absent today' : 'Marked absent'} · ${name}`;
    const body = status
      ? `${name} was marked ${status} for Sunday School on ${prettyDate(date)}.${more}`
      : `${name}'s attendance for ${prettyDate(date)} was cleared.${more}`;
    // Absences get their own red icon so parents can tell them apart at a glance.
    changes.push({ type: status === 'absent' ? 'absent' : 'attendance', title, body });
  }
  const previous = dollarTotal(before), total = dollarTotal(after);
  if (previous !== total || JSON.stringify(before.rewards || []) !== JSON.stringify(after.rewards || [])) {
    const delta = total - previous;
    const known = new Set((before.rewards || []).map(rewardKey));
    const latest = (after.rewards || []).filter(reward => !known.has(rewardKey(reward))).at(-1);
    const reason = latest?.reason ? ` for ${latest.reason}` : '';
    const title = delta > 0 ? `+${plural(delta, 'dollar')} · ${name}` : delta < 0 ? `−${plural(-delta, 'dollar')} · ${name}` : `Dollars updated · ${name}`;
    const body = delta > 0
      ? `${name} received ${plural(delta, 'dollar')}${reason}. Current total: ${total}.`
      : delta < 0
        ? `${plural(-delta, 'dollar')} were deducted from ${name}${reason}. Current total: ${total}.`
        : `${name}'s dollar records were updated. Current total: ${total}.`;
    changes.push({ type: 'dollars', title, body });
  }
  return changes;
}
const normalize = value => String(value || '').trim().toLowerCase();
export function homeworkMatches(student, homework) {
  return (!homework.classType || normalize(homework.classType) === 'all' || normalize(student.classType) === normalize(homework.classType)) &&
    (!homework.place || normalize(homework.place) === 'all' || normalize(student.place || student.location) === normalize(homework.place));
}
export function audienceMatches(person, audience) {
  const value = normalize(audience);
  if (value === 'all') return true;
  if (['parent', 'parents', 'all students', 'students'].includes(value)) return person.role === 'PARENT';
  if (['teacher', 'teachers'].includes(value)) return person.role === 'TEACHER';
  if (['admin', 'admins', 'administrator', 'administrators'].includes(value)) return person.role === 'ADMIN';
  // Named audiences must never fall back to broadcasting to everyone.
  return Boolean(value) && normalize(person.name) === value;
}

const studentSection = (studentId, section) => (studentId != null && studentId !== ''
  ? `/teacher/student-details?id=${encodeURIComponent(studentId)}&section=${section}`
  : '/teacher/view-students');
const homeFor = role => (role === 'PARENT' ? '/parent/dashboard' : role === 'ADMIN' ? '/admin/dashboard' : '/teacher/dashboard');

/** Where tapping a notification (or its Open button) lands, per category and recipient role. */
export function notificationLink(message = {}, role) {
  const parent = role === 'PARENT';
  const admin = role === 'ADMIN';
  switch (message.type) {
    case 'attendance':
    case 'absent': return parent ? '/parent/child?section=attendance' : studentSection(message.studentId, 'attendance');
    case 'dollars': return parent ? '/parent/child?section=dollars' : studentSection(message.studentId, 'dollars');
    case 'homework': return parent ? '/parent/dashboard?tab=homework' : '/teacher/homework';
    case 'announcement': return parent ? '/parent/notifications' : admin ? '/admin/notifications' : '/teacher/dashboard';
    case 'chat': return parent ? homeFor(role) : '/teacher/messaging';
    case 'complaint': return admin ? '/admin/complaints' : parent ? '/parent/complaints' : homeFor(role);
    case 'schedule': return parent ? homeFor(role) : '/teacher/schedule';
    case 'finance': return admin ? '/admin/finance' : homeFor(role);
    case 'teacher': return admin ? '/admin/verify-teachers' : role === 'TEACHER' ? '/teacher/profile' : homeFor(role);
    case 'student': return parent ? homeFor(role) : studentSection(message.studentId, 'performance');
    case 'report': return admin ? '/teacher/teacher-progress' : homeFor(role);
    default: return homeFor(role);
  }
}
