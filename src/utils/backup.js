// Plain-JSON backup of the records that matter. Timestamps become ISO strings,
// so the file is readable and can be re-imported with a short admin script.
export const BACKUP_COLLECTIONS = [
  'students', 'parents', 'teachers', 'admins', 'homeworks', 'notifications', 'timetables',
  'teacherProgress', 'complaints', 'offerings', 'expenses', 'attendance', 'attendance_summary',
];

export function toPlain(value) {
  if (value == null || typeof value !== 'object') return value;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value.latitude === 'number' && typeof value.longitude === 'number') return { latitude: value.latitude, longitude: value.longitude };
  if (Array.isArray(value)) return value.map(toPlain);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toPlain(item)]));
}

export function backupFileName(date = new Date()) {
  const pad = number => String(number).padStart(2, '0');
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}-${pad(date.getMinutes())}`;
  return `bethel-backup-${stamp}.json`;
}
