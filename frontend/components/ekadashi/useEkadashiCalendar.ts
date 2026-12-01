import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EkadashiLocation } from '../../utils/ekadashi/calendar';
import { DEFAULT_LOCATION_ID, findPreset } from '../../utils/ekadashi/locations';
import { CONFIRMED_ROWS } from '../../utils/ekadashi/confirmedDates';
import { dateKeyInTz, localMidnight } from '../../utils/ekadashi/timezone';
import type { DisplayEkadashi, EkadashiContent, ObservanceRecord } from '../../utils/ekadashi/types';
import { loadEkadashiContent } from '../../services/ekadashi';

const NO_RECORDS: ObservanceRecord[] = [];
// Dates follow the Sridham Mayapur calendar, so the location is fixed
const initialLocation = (): EkadashiLocation => findPreset(DEFAULT_LOCATION_ID)!;

export interface EkadashiCalendarState {
  location: EkadashiLocation;
  setLocation: (l: EkadashiLocation) => void;
  rows: DisplayEkadashi[];
  content: Record<string, EkadashiContent>;
  records: ObservanceRecord[];
  loading: boolean;
  todayKey: string;
  /** index in rows of the next (or current) fast */
  nextIndex: number;
  /** epoch ms when the fast begins (sunrise of the fast date, else local midnight) */
  fastStartMs: (row: DisplayEkadashi) => number;
  refresh: () => void;
}

export function useEkadashiCalendar(): EkadashiCalendarState {
  const [location, setLocationState] = useState<EkadashiLocation>(initialLocation);
  const [content, setContent] = useState<Record<string, EkadashiContent>>({});
  const records = NO_RECORDS;
  const rows = CONFIRMED_ROWS;
  const [contentLoaded, setContentLoaded] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    loadEkadashiContent(tick > 0)
      .then(setContent)
      .finally(() => setContentLoaded(true));
  }, [tick]);

  // ready only when dates, names/stories and the user's city have all arrived
  const loading = !contentLoaded;

  const setLocation = useCallback(
    (l: EkadashiLocation) => setLocationState(l),
    []
  );

  const todayKey = dateKeyInTz(Date.now(), location.tz);

  const fastStartMs = useCallback(
    (row: DisplayEkadashi) =>
      row.calc && row.calc.fastDate === row.fastDate && row.calc.sunriseOnFast !== null
        ? row.calc.sunriseOnFast
        : localMidnight(row.fastDate, location.tz),
    [location.tz]
  );

  const nextIndex = useMemo(() => {
    // the fast stays "current" through its parana day
    const i = rows.findIndex((r) => r.paranaDate >= todayKey);
    return i === -1 ? rows.length - 1 : i;
  }, [rows, todayKey]);

  return {
    location,
    setLocation,
    rows,
    content,
    records,
    loading,
    todayKey,
    nextIndex,
    fastStartMs,
    refresh: () => setTick((t) => t + 1),
  };
}
