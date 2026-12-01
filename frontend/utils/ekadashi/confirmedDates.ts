import type { DisplayEkadashi } from './types';

/**
 * Ekadashi dates confirmed against the Sridham Mayapur calendar.
 * [slug, fasting date, break-the-fast date]. Break the fast is always the next day after sunrise.
 * Ekadashis after the last entry are "to be updated".
 */
const CONFIRMED: [string, string, string][] = [
  ['utpanna', '2026-12-04', '2026-12-05'],
  ['mokshada', '2026-12-20', '2026-12-21'],
  ['saphala', '2027-01-03', '2027-01-04'],
  ['putrada-pausha', '2027-01-19', '2027-01-20'],
  ['shat-tila', '2027-02-02', '2027-02-03'],
  ['bhaimi', '2027-02-17', '2027-02-18'],
  ['vijaya', '2027-03-04', '2027-03-05'],
  ['amalaki', '2027-03-18', '2027-03-19'],
];

export const LAST_CONFIRMED_DATE = CONFIRMED[CONFIRMED.length - 1][1];

export const CONFIRMED_ROWS: DisplayEkadashi[] = CONFIRMED.map(([slug, fastDate, paranaDate]) => ({
  key: `${slug}_${fastDate}`,
  slug,
  fastDate,
  paranaDate,
  status: 'verified',
  discrepancies: [],
}));
