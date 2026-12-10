// Saved records keep their original place value so filters, homework matching and
// exports stay linked to existing data. Only the text people see is corrected.
const DISPLAY_FIXES = { 'gandhiji conly': 'Gandhiji Colony' };

/** Readable place name for display (e.g. "Gandhiji Conly" is shown as "Gandhiji Colony"). */
export const placeLabel = value => {
  if (value == null) return value;
  return DISPLAY_FIXES[String(value).trim().toLowerCase()] || value;
};
