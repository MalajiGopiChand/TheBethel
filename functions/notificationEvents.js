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
    changes.push({ type: 'attendance', title, body });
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
