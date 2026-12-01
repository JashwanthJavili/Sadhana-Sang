/** A guide / temple value worth showing: empty for blanks and placeholders such as "N/A". */
export const known = (v?: string | null) => {
  const s = (v || '').trim();
  return s && !['n/a', 'na', 'none', 'not specified', '-'].includes(s.toLowerCase()) ? s : '';
};
