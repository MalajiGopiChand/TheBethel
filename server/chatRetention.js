// Teachers Live Chat keeps the current month and the two before it (India time).
// On 1 April, everything sent before 1 February (i.e. January and older) is removed.
const IST_OFFSET_MS = 330 * 60 * 1000;
export const KEEP_MONTHS = 3;

export function chatRetentionCutoff(now = Date.now()) {
  const ist = new Date(now + IST_OFFSET_MS);
  const firstKeptMonthUtc = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - (KEEP_MONTHS - 1), 1);
  return new Date(firstKeptMonthUtc - IST_OFFSET_MS);
}
