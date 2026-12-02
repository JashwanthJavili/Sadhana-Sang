import { getJapaGoal } from '../utils/japaGoal';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ref, get } from 'firebase/database';
import { PenLine, ChevronRight, ArrowRight, Flame, Heart, Users, MessagesSquare } from 'lucide-react';
import { useEkadashiCalendar } from '../components/ekadashi/useEkadashiCalendar';
import { ekadashiName } from '../components/ekadashi/shared';
import { paranaLabel } from '../utils/ekadashi/merge';
import { db } from '../services/firebase';
import { contentPath } from '../services/guest';
import { getAllEntries } from '../services/storage';
import { DailyEntry } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useUserData } from '../contexts/UserDataContext';
import InviteBanner from '../components/InviteBanner';
import GuestJoinBanner from '../components/GuestJoinBanner';
import { PageLoader } from '../components/LoadingScreen';
import { localDateKey, shiftDateKey, parseDateKey, daysUntil } from '../utils/date';
// @ts-ignore
import heroImage from '../utils/Images/krishna-embrace.jpg';

/* -------------------------------------------------------------------------- */
/* Types, constants & in-memory cache                                          */
/* -------------------------------------------------------------------------- */

interface ChantingSession {
  id: string;
  rounds: number;
  timestamp: number;
}
interface ChantingStats {
  totalRounds: number;
  totalTime: number;
}
interface Festival {
  id: string;
  name: string;
  date: string;
  shortDescription?: string;
}

interface DashboardData {
  entries: DailyEntry[];
  sessions: ChantingSession[];
  stats: ChantingStats | null;
  festivals: Festival[] | null;
}

const safeGet = async (path: string) => {
  try {
    const snap = await get(ref(db, path));
    return snap.exists() ? snap.val() : null;
  } catch {
    return null;
  }
};

/* -------------------------------------------------------------------------- */
/* Dashboard                                                                   */
/* -------------------------------------------------------------------------- */

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const { userSettings } = useUserData();
  const navigate = useNavigate();
  const isGuest = user?.uid === 'guest';

  // Always wait for fresh data - never paint stale numbers first
  const [data, setData] = useState<DashboardData>({ entries: [], sessions: [], stats: null, festivals: null });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const uid = user.uid;

    const update = (patch: Partial<DashboardData>) => {
      if (cancelled) return;
      setData((prev) => ({ ...prev, ...patch }));
    };

    const load = async () => {
      // 1) Personal data - needed for the first paint
      const [entries, sessionsVal, statsVal] = await Promise.all([
        getAllEntries(uid).catch(() => [] as DailyEntry[]),
        isGuest ? null : safeGet(`users/${uid}/chantingSessions`),
        isGuest ? null : safeGet(`users/${uid}/chantingStats`),
      ]);
      update({
        entries,
        sessions: sessionsVal ? (Object.values(sessionsVal) as ChantingSession[]) : [],
        stats: statsVal,
      });
      if (!cancelled) setLoading(false);

      // 2) Shared calendar - loads in the background
      const festivalsVal = await safeGet(contentPath('festivals'));
      update({
        festivals: festivalsVal ? Object.entries(festivalsVal).map(([id, v]: [string, any]) => ({ id, ...v })) : [],
      });
    };

    load();
    window.addEventListener('userDataUpdated', load);
    return () => {
      cancelled = true;
      window.removeEventListener('userDataUpdated', load);
    };
  }, [user, isGuest]);

  /* ------------------------------ derived data ----------------------------- */

  const { entries, sessions, festivals } = data;
  const today = localDateKey();

  const roundsByDay = useMemo(() => {
    const map = new Map<string, number>();
    sessions.forEach((s) => {
      if (!s?.timestamp) return;
      const key = localDateKey(new Date(s.timestamp));
      map.set(key, (map.get(key) || 0) + (Number(s.rounds) || 0));
    });
    // A planner entry may record more rounds (e.g. chanted on physical beads)
    entries.forEach((e) => {
      const r = Number(e.metrics?.chantingRounds) || 0;
      if (r > (map.get(e.id) || 0)) map.set(e.id, r);
    });
    return map;
  }, [sessions, entries]);

  const practicedDays = useMemo(() => {
    const set = new Set<string>();
    roundsByDay.forEach((r, k) => r > 0 && set.add(k));
    entries.forEach((e) => set.add(e.id));
    return set;
  }, [roundsByDay, entries]);

  const roundsToday = roundsByDay.get(today) || 0;
  const goal = getJapaGoal();
  const remaining = Math.max(goal - roundsToday, 0);

  const streak = useMemo(() => {
    let day = practicedDays.has(today) ? today : shiftDateKey(today, -1);
    let count = 0;
    while (practicedDays.has(day)) {
      count++;
      day = shiftDateKey(day, -1);
    }
    return count;
  }, [practicedDays, today]);

  const week = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const key = shiftDateKey(today, i - 6);
        return {
          key,
          label: parseDateKey(key).toLocaleDateString('en-IN', { weekday: 'narrow' }),
          rounds: roundsByDay.get(key) || 0,
          isToday: key === today,
        };
      }),
    [roundsByDay, today]
  );
  const weekMax = Math.max(goal, 1, ...week.map((d) => d.rounds));

  // Single nearest upcoming item: next Ekadashi (astronomical calendar) or next festival
  const ekadashi = useEkadashiCalendar();
  const nextEkRow = ekadashi.loading ? undefined : ekadashi.rows[ekadashi.nextIndex];
  const nextEkadasi =
    nextEkRow && nextEkRow.paranaDate >= ekadashi.todayKey
      ? {
          kind: 'ekadashi' as const,
          name: ekadashiName(nextEkRow.slug, ekadashi.content),
          date: nextEkRow.fastDate,
          effective: nextEkRow.fastDate < today ? today : nextEkRow.fastDate,
          to: `/ekadashi/${nextEkRow.slug}?date=${nextEkRow.fastDate}`,
          parana: paranaLabel(nextEkRow, ekadashi.location.tz),
          note: '',
        }
      : undefined;
  const nextFestival = (festivals || [])
    .filter((f) => f.date && f.date >= today && !/ekad/i.test(f.name))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const festivalItem = nextFestival
    ? {
        kind: 'festival' as const,
        name: nextFestival.name,
        date: nextFestival.date,
        effective: nextFestival.date,
        to: `/festival/${nextFestival.id}`,
        parana: null as ReturnType<typeof paranaLabel>,
        note: nextFestival.shortDescription || '',
      }
    : undefined;
  const nextItem =
    nextEkadasi && festivalItem
      ? festivalItem.effective < nextEkadasi.effective
        ? festivalItem
        : nextEkadasi
      : nextEkadasi || festivalItem;
  const upcomingLoading = !nextItem && (ekadashi.loading || festivals === null);

  /* ------------------------------- greeting ------------------------------- */

  const hour = new Date().getHours();
  // one short line a day, the same for everyone on a given date
  const THOUGHTS = [
    'Do your duty, leave the fruits.',
    'Lift yourself by your own mind.',
    'The restless mind can be trained.',
    'Offer a flower with love.',
    'Devotion brings lasting peace.',
    'Even small progress protects.',
    'Be steady in joy and sorrow.',
    'Always remember Krishna.',
    'Faith leads to peace.',
    'Krishna is the friend of all.',
  ];
  const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000);
  const thought = THOUGHTS[dayOfYear % THOUGHTS.length];
  const name = userSettings?.userName || user?.displayName || 'Member';
  const dateLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  // wait for everything on the page (incl. the upcoming Ekadashi / festival) before painting
  if (loading || ekadashi.loading || festivals === null) return <PageLoader label="Preparing your day…" />;

  const formatCountdown = (key: string, kind: 'ekadashi' | 'festival') => {
    const d = daysUntil(key);
    if (d < 0) return kind === 'ekadashi' ? 'Break your fast today' : 'Today';
    return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`;
  };
  const formatDate = (key: string) =>
    parseDateKey(key).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  const quickLinks = [
    { to: '/planner', label: 'Planner', icon: <PenLine size={18} />, tint: 'bg-white ring-saffron-100 hover:ring-saffron-200', ic: 'text-saffron-600' },
    { to: '/journal', label: 'Journal', icon: <Heart size={18} />, tint: 'bg-white ring-saffron-100 hover:ring-saffron-200', ic: 'text-saffron-600' },
    { to: '/community', label: 'Community', icon: <Users size={18} />, tint: 'bg-white ring-saffron-100 hover:ring-saffron-200', ic: 'text-saffron-600' },
    { to: '/questions', label: 'Forum', icon: <MessagesSquare size={18} />, tint: 'bg-white ring-saffron-100 hover:ring-saffron-200', ic: 'text-saffron-600' },
  ];

  /* -------------------------------- render -------------------------------- */

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 sm:space-y-4">
      {/* 1. Greeting */}
      <section className="relative animate-rise-in overflow-hidden rounded-3xl bg-gradient-to-br from-saffron-50 via-white to-lotus-50 text-maroon-900 shadow-soft ring-1 ring-saffron-100">
        <img
          src={heroImage}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-[42%] object-cover object-[45%_20%] opacity-90 [mask-image:linear-gradient(to_right,transparent,black_65%)] sm:w-[36%] sm:opacity-100"
        />
        <div className={`relative flex items-center px-5 sm:px-7 ${isGuest ? 'min-h-[84px] py-3 sm:min-h-[96px]' : 'min-h-[128px] py-5 sm:min-h-[144px]'}`}>
          <div className="min-w-0 max-w-[66%] sm:max-w-md">
            <p className="text-[13px] font-semibold tracking-wide text-saffron-700">Welcome back</p>
            <h1 className="mt-0.5 truncate text-xl font-semibold leading-tight sm:text-2xl">{name}</h1>
            <p className="mt-1.5 truncate text-[13.5px] text-maroon-900/70">{thought}</p>
          </div>
        </div>
      </section>

      <GuestJoinBanner className="animate-rise-in" />

      {/* 2. Today's japa — compact */}
      <section className="animate-rise-in rounded-3xl bg-white p-3.5 shadow-soft ring-1 ring-saffron-100 sm:p-4">
        <div className="flex items-center gap-4">
          <div className="relative h-16 w-16 shrink-0">
            <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="#FFEBD4" strokeWidth="3.5" />
              <circle
                cx="18"
                cy="18"
                r="15.5"
                fill="none"
                stroke="#F2912F"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={`${goal > 0 ? Math.min(roundsToday / goal, 1) * 97.4 : roundsToday > 0 ? 97.4 : 0} 97.4`}
                className="transition-all duration-700"
              />
            </svg>
            <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="text-lg font-semibold tabular-nums text-maroon-900">{roundsToday}</span>
              {goal > 0 && <span className="text-[9px] font-medium text-[#6B5D58]">/ {goal}</span>}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-maroon-900">Today's japa</h2>
              {streak > 0 && (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-maroon-900/60">
                  <Flame size={13} className="text-saffron-500" /> {streak}d
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-[#6B5D58]">
              {goal > 0
                ? roundsToday >= goal
                  ? `Goal of ${goal} reached`
                  : `${remaining} more to your goal`
                : `${roundsToday} round${roundsToday === 1 ? '' : 's'} today`}
            </p>
            <div className="mt-2 flex items-end gap-1" aria-label="Rounds in the last 7 days">
              {week.map((d) => (
                <div key={d.key} className="flex h-5 flex-1 items-end" title={`${d.label}: ${d.rounds} rounds`}>
                  <div
                    className={`w-full rounded-sm transition-all duration-700 ${d.isToday ? 'bg-saffron-400' : 'bg-saffron-100'}`}
                    style={{ height: `${Math.max((d.rounds / weekMax) * 100, d.rounds > 0 ? 15 : 10)}%` }}
                  />
                </div>
              ))}
            </div>
          </div>
          <button
            onClick={() => navigate('/chanting')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gold-400 text-maroon-900 shadow-sm hover:bg-gold-500 transition active:scale-95"
            aria-label={roundsToday > 0 ? 'Continue chanting' : 'Start chanting'}
            style={{ minHeight: 0 }}
          >
            <ArrowRight size={18} />
          </button>
        </div>
      </section>

      {/* 3. Next upcoming (single item) */}
      {upcomingLoading ? (
        <div className="skeleton h-28 rounded-3xl" />
      ) : nextItem ? (
        <Link
          to={nextItem.to}
          className="group block animate-rise-in rounded-3xl bg-gradient-to-br from-lotus-50 to-white p-4 shadow-soft ring-1 ring-lotus-100 transition hover:-translate-y-0.5 hover:ring-lotus-200 sm:p-5"
          style={{ minHeight: 0 }}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-lotus-700">
            Coming up · {nextItem.kind === 'ekadashi' ? 'Ekadashi' : 'Festival'}
          </p>
          <div className="mt-2 flex items-start justify-between gap-3">
            <h2 className="min-w-0 break-words text-xl font-semibold leading-snug text-maroon-900">{nextItem.name}</h2>
            <ChevronRight size={20} className="mt-1 shrink-0 text-maroon-900/35 transition group-hover:translate-x-0.5 group-hover:text-lotus-600" />
          </div>
          <p className="mt-1 text-sm text-maroon-900/65">
            <span className="font-semibold text-lotus-700">{formatCountdown(nextItem.date, nextItem.kind)}</span>
            <span className="mx-1.5 text-maroon-900/30">·</span>
            {formatDate(nextItem.date)}
          </p>
          {nextItem.parana && (
            <p className="mt-2 break-words text-xs text-[#6B5D58]">
              Break the fast: next day after sunrise
            </p>
          )}
          {nextItem.note && <p className="mt-1.5 line-clamp-1 break-words text-sm text-maroon-900/60">{nextItem.note}</p>}
        </Link>
      ) : (
        <p className="animate-rise-in rounded-2xl bg-sandal-50 px-4 py-3 text-sm text-[#6B5D58] ring-1 ring-sandal-200">
          No upcoming festivals or Ekadashi right now.
        </p>
      )}

      {/* 4. Quick actions */}
      <h2 className="animate-rise-in px-1 pt-2 text-[15px] font-semibold text-maroon-900">Explore more</h2>
      <section className="animate-rise-in -mt-1 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {quickLinks.map((q) => (
          <Link
            key={q.to}
            to={q.to}
            className={`flex h-12 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-maroon-900 ring-1 transition active:scale-[0.98] ${q.tint}`}
            style={{ minHeight: 0 }}
          >
            <span className={q.ic}>{q.icon}</span>
            {q.label}
          </Link>
        ))}
      </section>

      <InviteBanner className="animate-rise-in" />
    </div>
  );
};

export default Dashboard;
