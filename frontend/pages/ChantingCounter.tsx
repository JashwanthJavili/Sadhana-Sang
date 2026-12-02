import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X, Settings2, RotateCcw, Vibrate, Bell, Info } from 'lucide-react';
import { Wheel, WheelGroup } from '../components/planner/Wheel';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ChantingSession, loadSessions, saveSession } from '../services/japa';
import { localDateKey, parseDateKey, daysUntil } from '../utils/date';
import { JAPA_SETTINGS_KEY } from '../utils/japaGoal';

/* -------------------------------------------------------------------------- */
/* State                                                                       */
/* -------------------------------------------------------------------------- */

interface Live {
  beads: number;
  rounds: number;
  laps: number[]; // seconds per finished round
  startedAt: number | null;
  roundStartedAt: number | null;
}

interface JapaSettings {
  goal: number; // 0 = no goal
  perRound: number;
  vibrate: boolean;
  sound: boolean;
}

const EMPTY: Live = { beads: 0, rounds: 0, laps: [], startedAt: null, roundStartedAt: null };
const DEFAULT_SETTINGS: JapaSettings = { goal: 0, perRound: 108, vibrate: true, sound: true };
const SETTINGS_KEY = JAPA_SETTINGS_KEY;

const readJSON = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
};
const writeJSON = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked */
  }
};

const time12 = (hhmm: string) => {
  const [h, m] = (hhmm || '').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

const mins = (sec: number) => {
  const m = Math.max(1, Math.round(sec / 60));
  return m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`;
};

/* -------------------------------------------------------------------------- */
/* Bell + vibration                                                            */
/* -------------------------------------------------------------------------- */

let audioCtx: AudioContext | null = null;
const playBell = () => {
  try {
    audioCtx ||= new (window.AudioContext || (window as any).webkitAudioContext)();
    const ctx = audioCtx;
    const now = ctx.currentTime;
    [
      [523, 0.35, 1.8],
      [659, 0.22, 1.6],
      [784, 0.16, 1.4],
    ].forEach(([freq, vol, dur]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      o.connect(g);
      g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(vol, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.start(now);
      o.stop(now + dur);
    });
  } catch {
    /* no audio */
  }
};

const pad = (n: number, w = 2) => String(Math.max(0, Math.floor(n))).padStart(w, '0');
const clock = (ms: number) => {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${pad(s / 3600)}:${pad((s % 3600) / 60)}:${pad(s % 60)}`;
};

const buzz = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
};

/* -------------------------------------------------------------------------- */
/* Small pieces                                                                */
/* -------------------------------------------------------------------------- */

const Switch: React.FC<{ on: boolean; onChange: (v: boolean) => void; label: string }> = ({ on, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    onClick={() => onChange(!on)}
    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${on ? 'bg-gradient-to-r from-saffron-300 to-saffron-400' : 'bg-sandal-300'}`}
    style={{ minHeight: 0 }}
  >
    <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ${on ? 'left-6' : 'left-1'}`} />
  </button>
);

/** Round tap target: soft glow, smooth progress ring, calm centre */

/**
 * Counts a bead only for a deliberate tap on the circle itself:
 * - the finger must land inside the circle (not its corners or anything around it)
 * - it must lift inside the circle without sliding (so scrolling never counts)
 * - palms / large contacts and multi-finger touches are ignored
 */
const useCircleTap = (onCount: () => void) => {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const inside = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const radius = Math.min(r.width, r.height) / 2;
    return Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) <= radius * 0.92;
  };
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || start.current) return;
      if (e.pointerType === 'touch' && (e.width > 48 || e.height > 48)) return; // palm
      if (!inside(e)) return;
      start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (!s || s.id !== e.pointerId) return;
      start.current = null;
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12 || !inside(e)) return;
      onCount();
    },
    onPointerCancel: () => {
      start.current = null;
    },
    onPointerLeave: () => {
      start.current = null;
    },
  };
};

const TapCircle: React.FC<{ value: number; total: number; className?: string; children: React.ReactNode }> = ({ value, total, className = '', children }) => {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className={`relative aspect-square ${className}`}>
      <div className="pointer-events-none absolute inset-[6%] rounded-full bg-saffron-200/40 blur-2xl" />
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="2.5" className="stroke-saffron-100" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value / total)}
          className="stroke-saffron-400 transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>
      <div className="absolute inset-[8%] flex flex-col items-center justify-center rounded-full bg-gradient-to-b from-white to-saffron-50 text-center shadow-[0_14px_36px_-14px_rgba(242,145,47,0.35)] ring-1 ring-saffron-100">
        {children}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Page                                                                        */
/* -------------------------------------------------------------------------- */

export default function ChantingCounter() {
  const { user } = useAuth();
  const { showSuccess, showWarning } = useToast();
  const uid = user?.uid || 'guest';
  const liveKey = `ss_japa_live_${uid}`;

  const [settings, setSettings] = useState<JapaSettings>(() => ({ ...readJSON(SETTINGS_KEY, DEFAULT_SETTINGS), perRound: 108 }));
  const [live, setLiveState] = useState<Live>(() => readJSON(liveKey, EMPTY));
  const liveRef = useRef(live);
  const [sessions, setSessions] = useState<ChantingSession[]>([]);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const savedTodayRef = useRef(0);
  const flushingRef = useRef(false);
  const [focus, setFocus] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pulse, setPulse] = useState(0);
  const [showInfo, setShowInfo] = useState(false);
  const [showPicker, setShowPicker] = useState(false);

  // Sitting timer. Time already sat is kept; it pauses when you leave this page
  // and picks up again with the next bead (or a tap on the Time tile).
  const timeKey = `ss_japa_time_${uid}`;
  const [elapsed, setElapsed] = useState(() => Number(localStorage.getItem(timeKey)) || 0);
  const [runStart, setRunStart] = useState<number | null>(null);
  const [nowTs, setNowTs] = useState(() => Date.now());
  const timerRef = useRef({ elapsed, runStart });
  timerRef.current = { elapsed, runStart };
  const saveElapsed = (ms: number) => {
    try {
      localStorage.setItem(timeKey, String(Math.round(ms)));
    } catch {
      /* storage blocked */
    }
  };
  const startTimer = useCallback(() => {
    if (timerRef.current.runStart) return;
    const now = Date.now();
    timerRef.current.runStart = now;
    setNowTs(now);
    setRunStart(now);
  }, []);
  const pauseTimer = useCallback(() => {
    const { elapsed: e, runStart: r } = timerRef.current;
    if (!r) return;
    const total = e + (Date.now() - r);
    timerRef.current = { elapsed: total, runStart: null };
    setElapsed(total);
    setRunStart(null);
    saveElapsed(total);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeKey]);
  const resetTimer = () => {
    timerRef.current = { elapsed: 0, runStart: null };
    setElapsed(0);
    setRunStart(null);
    saveElapsed(0);
  };
  useEffect(() => {
    if (!runStart) return;
    const t = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [runStart]);
  // leaving the page pauses the timer
  useEffect(
    () => () => {
      const { elapsed: e, runStart: r } = timerRef.current;
      if (r) saveElapsed(e + (Date.now() - r));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [timeKey]
  );
  const timeMs = elapsed + (runStart ? nowTs - runStart : 0);

  // long press on the Time tile resets it, a short tap starts / pauses
  const pressTimer = useRef<number | undefined>(undefined);
  const longPressed = useRef(false);
  const onTimePressStart = () => {
    longPressed.current = false;
    window.clearTimeout(pressTimer.current);
    pressTimer.current = window.setTimeout(() => {
      longPressed.current = true;
      resetTimer();
      buzz(60);
    }, 650);
  };
  const onTimePressEnd = () => window.clearTimeout(pressTimer.current);
  const onTimeClick = () => {
    if (longPressed.current) return;
    if (timerRef.current.runStart) pauseTimer();
    else startTimer();
  };

  const setLive = useCallback(
    (next: Live) => {
      liveRef.current = next;
      setLiveState(next);
      writeJSON(liveKey, next);
    },
    [liveKey]
  );

  const updateSettings = (patch: Partial<JapaSettings>) =>
    setSettings((s) => {
      const next = { ...s, ...patch };
      writeJSON(SETTINGS_KEY, next);
      return next;
    });

  useEffect(() => {
    setSessionsLoaded(false);
    loadSessions(uid).then((s) => {
      setSessions(s);
      setSessionsLoaded(true);
    });
  }, [uid]);

  // Restore the in-progress count (bead + round) whenever the page/user changes
  useEffect(() => {
    const saved = readJSON(liveKey, EMPTY);
    liveRef.current = saved;
    setLiveState(saved);
  }, [liveKey]);

  // Keep the screen awake in full-screen mode
  useEffect(() => {
    if (!focus) return;
    let lock: any = null;
    let done = false;
    (async () => {
      try {
        lock = await (navigator as any).wakeLock?.request('screen');
        if (done) lock?.release?.();
      } catch {
        /* not supported */
      }
    })();
    return () => {
      done = true;
      lock?.release?.();
    };
  }, [focus]);

  /* ----------------------------- counting ----------------------------- */

  const count = useCallback(() => {
    const now = Date.now();
    let l = { ...liveRef.current };
    if (!l.startedAt) l = { ...l, startedAt: now, roundStartedAt: now };

    if (l.beads + 1 >= settings.perRound) {
      const rounds = l.rounds + 1;
      l = { ...l, beads: 0, rounds, laps: [...l.laps, (now - (l.roundStartedAt || now)) / 1000], roundStartedAt: now };
      if (settings.sound) playBell();
      if (settings.vibrate) buzz([220, 90, 220]);
      if (settings.goal && savedTodayRef.current + rounds === settings.goal) showSuccess('Goal reached!', 'Hare Krishna');
    } else {
      l = { ...l, beads: l.beads + 1 };
      if (settings.vibrate) buzz(90);
    }
    setLive(l);
    setPulse((p) => p + 1);
  }, [settings, setLive, showSuccess]);

  const reset = () => {
    setLive(EMPTY);
    resetTimer();
    setConfirmReset(false);
    setShowSettings(false);
  };

  // Keyboard: Space to count
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (showSettings || (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable))) return;
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) count();
      } else if (e.key === 'Escape') setFocus(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count, showSettings]);

  /* ----------------------------- auto-save ----------------------------- */

  const today = localDateKey();
  const savedToday = useMemo(
    () => sessions.filter((s) => localDateKey(new Date(s.timestamp)) === today).reduce((a, s) => a + (Number(s.rounds) || 0), 0),
    [sessions, today]
  );
  savedTodayRef.current = savedToday;

  // live.rounds = finished rounds not yet saved. Each completed round is saved
  // automatically; if offline they stay pending here and are retried.
  const flush = useCallback(async () => {
    const l = liveRef.current;
    if (flushingRef.current || !sessionsLoaded || l.rounds <= 0) return;
    flushingRef.current = true;
    const rounds = l.rounds;
    const laps = l.laps.slice(0, rounds);
    try {
      const started = l.startedAt || Date.now();
      const session = await saveSession(
        uid,
        { rounds, beads: 0, beadsPerRound: settings.perRound, startedAt: started, durationSec: laps.reduce((a, s) => a + s, 0), laps },
        savedTodayRef.current
      );
      setSessions((s) => [session, ...s]);
      const cur = liveRef.current;
      const pending = Math.max(cur.rounds - rounds, 0);
      setLive({ ...cur, rounds: pending, laps: cur.laps.slice(rounds), startedAt: pending ? cur.startedAt : cur.roundStartedAt });
    } catch (e) {
      console.error(e);
      showWarning('Could not save round', 'It is kept on this phone and will be saved when you are back online.');
    } finally {
      flushingRef.current = false;
    }
  }, [uid, sessionsLoaded, settings.perRound, setLive, showWarning]);

  useEffect(() => {
    if (live.rounds > 0) flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, [live.rounds, flush]);

  const circleTap = useCircleTap(count);

  /* ----------------------------- derived ----------------------------- */

  const goal = settings.goal;
  const todayTotal = savedToday + live.rounds;
  const hasCount = live.rounds > 0 || live.beads > 0;
  const left = Math.max(goal - todayTotal, 0);

  const dayName = (ts: number) => {
    const off = daysUntil(localDateKey(new Date(ts)));
    return off === 0 ? 'Today' : off === -1 ? 'Yesterday' : parseDateKey(localDateKey(new Date(ts))).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  const renderCount = (big?: boolean) => (
    <>
      <span key={pulse} className={`font-semibold leading-none tabular-nums text-maroon-900 animate-[japaPop_160ms_ease-out] ${big ? 'text-8xl' : 'text-6xl'}`}>
        {live.beads}
      </span>
      <span className="mt-1.5 text-xs font-medium text-[#6B5D58]">
        of {settings.perRound}
      </span>
    </>
  );

  /* ----------------------------- render ----------------------------- */

  const recent = sessions.filter((s) => s.rounds > 0 || s.beads > 0).slice(0, 4);
  const pct = goal > 0 ? Math.min(100, Math.round((todayTotal / goal) * 100)) : 0;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <style>{`@keyframes japaPop { 0% { transform: scale(0.92); opacity: .6 } 100% { transform: scale(1); opacity: 1 } }`}</style>

      {/* Beads and time */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-sandal-200">
        <div className="grid grid-cols-2 divide-x divide-sandal-200/70">
          <button
            type="button"
            onClick={() => setShowPicker(true)}
            className="min-w-0 px-4 py-3.5 text-left transition active:bg-sandal-50"
            aria-label="Beads — tap to set the count"
            style={{ minHeight: 0 }}
          >
            <p className="text-xs font-medium text-[#6B5D58]">Beads</p>
            <p className="mt-1 truncate text-2xl font-semibold tabular-nums text-maroon-900">
              {pad(todayTotal, 3)}
              <span className="px-0.5 text-maroon-900/30">:</span>
              <span className="text-saffron-700">{pad(live.beads, 3)}</span>
            </p>
          </button>
          <button
            type="button"
            onPointerDown={onTimePressStart}
            onPointerUp={onTimePressEnd}
            onPointerLeave={onTimePressEnd}
            onPointerCancel={onTimePressEnd}
            onContextMenu={(e) => e.preventDefault()}
            onClick={onTimeClick}
            className="min-w-0 select-none px-4 py-3.5 text-left transition active:bg-sandal-50 [-webkit-touch-callout:none]"
            aria-label="Time — tap to start or pause, hold to reset"
            style={{ minHeight: 0 }}
          >
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#6B5D58]">
              Time {runStart && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-saffron-500" />}
            </p>
            <p className="mt-1 truncate text-2xl font-semibold tabular-nums text-maroon-900">{clock(timeMs)}</p>
          </button>
        </div>
        {goal > 0 && (
          <div className="border-t border-sandal-200/70 px-4 py-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-[#6B5D58]">
              <span>Daily goal</span>
              <span className="font-medium text-maroon-900/70">{left ? `${todayTotal} of ${goal} rounds` : 'Reached for today'}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sandal-100">
              <div className="h-full rounded-full bg-gradient-to-r from-saffron-300 to-saffron-400 transition-[width] duration-500" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setShowInfo((v) => !v)}
          aria-expanded={showInfo}
          className="flex w-full items-center justify-between border-t border-sandal-200/70 px-4 py-2 text-left text-xs font-medium text-[#6B5D58] transition active:bg-sandal-50"
          style={{ minHeight: 0 }}
        >
          <span className="flex items-center gap-1.5">
            <Info size={14} /> What do these mean?
          </span>
          <span className={`text-[#6B5D58] transition-transform ${showInfo ? 'rotate-180' : ''}`}>▾</span>
        </button>
        {showInfo && (
          <div className="animate-fadeIn space-y-1.5 border-t border-sandal-200/70 bg-sandal-50/60 px-4 py-3 text-xs leading-relaxed text-maroon-900/70">
            <p>
              <b className="text-maroon-900">Beads</b> — rounds done today : the bead you are on. Tap it to set the count.
            </p>
            <p>
              <b className="text-maroon-900">Time</b> — hours : minutes : seconds. Tap to start or pause, hold to reset. It pauses when you leave this page.
            </p>
            {goal > 0 && (
              <p>
                <b className="text-maroon-900">Goal</b> — {left ? `${left} round${left === 1 ? '' : 's'} to go` : 'reached for today'}.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Counter */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-saffron-50 via-white to-white px-4 pb-4 pt-7 shadow-card ring-1 ring-saffron-100 sm:px-5">
        <button
          type="button"
          {...circleTap}
          onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && e.preventDefault()}
          className="relative mx-auto block w-full max-w-[280px] select-none rounded-full outline-none transition-transform duration-100 [-webkit-tap-highlight-color:transparent] [touch-action:manipulation] focus-visible:ring-2 focus-visible:ring-saffron-400 active:scale-[0.98]"
          aria-label={`Count. ${live.beads} beads, round ${live.rounds + 1}`}
        >
          <TapCircle value={live.beads} total={settings.perRound}>
            {renderCount()}
          </TapCircle>
        </button>

        <p className="mt-3 h-4 text-center text-xs text-[#6B5D58]">{!hasCount ? 'Tap the circle to start counting' : ''}</p>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setFocus(true)}
            className="btn h-11 border border-saffron-200 bg-saffron-100 text-saffron-800 hover:bg-saffron-200"
            style={{ minHeight: 0 }}
          >
            <Maximize2 size={17} /> Full screen
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="btn h-11 border border-saffron-200 bg-saffron-100 text-saffron-800 hover:bg-saffron-200"
            style={{ minHeight: 0 }}
          >
            <Settings2 size={17} /> Settings
          </button>
        </div>
      </section>

      {/* Recent */}
      <div className="rounded-2xl bg-white p-4 shadow-soft ring-1 ring-sandal-200">
        <p className="text-sm font-semibold text-maroon-900">Recent</p>
        {!sessionsLoaded && (
          <div className="space-y-2 py-2">
            <div className="h-4 animate-pulse rounded bg-sandal-100" />
            <div className="h-4 animate-pulse rounded bg-sandal-100" />
          </div>
        )}
        {sessionsLoaded && recent.length === 0 && <p className="py-4 text-center text-sm text-[#6B5D58]">No recent activity</p>}
        <ul className="mt-1 divide-y divide-sandal-200/70">
          {recent.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span className="min-w-0 truncate text-maroon-900/65">
                {dayName(s.timestamp)} · {time12(s.startTime)}
              </span>
              <span className="shrink-0 text-right font-semibold text-maroon-900">
                {s.rounds > 0 ? `${s.rounds} round${s.rounds === 1 ? '' : 's'}` : `${s.beads} beads`}
                {s.duration ? <span className="ml-1.5 font-normal text-[#6B5D58]">({mins(s.duration)})</span> : null}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* ===================== Full screen ===================== */}
      {focus &&
        createPortal(
          <div
            className="fixed inset-0 z-[140] flex select-none flex-col bg-gradient-to-b from-sandal-50 via-white to-sandal-50 [touch-action:manipulation] [-webkit-tap-highlight-color:transparent]"
            role="dialog"
            aria-modal="true"
            aria-label="Full screen — tap the circle to count"
          >
            <div className="flex items-center justify-between px-5" style={{ paddingTop: 'max(1.25rem, env(safe-area-inset-top))' }} data-no-count>
              <span className="rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-maroon-900 shadow-soft ring-1 ring-sandal-200">
                {todayTotal} round{todayTotal === 1 ? '' : 's'} today
              </span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setFocus(false)} className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-maroon-800 shadow-soft ring-1 ring-sandal-200" aria-label="Close full screen" style={{ minHeight: 0 }}>
                  <X size={20} />
                </button>
              </div>
            </div>
            <div className="flex flex-1 items-center justify-center px-6">
              <div
                role="button"
                tabIndex={0}
                {...circleTap}
                className="w-full max-w-[min(80vw,55vh)] select-none rounded-full outline-none active:scale-[0.98]"
                aria-label="Count"
              >
                <TapCircle value={live.beads} total={settings.perRound} className="w-full">
                  {renderCount(true)}
                </TapCircle>
              </div>
            </div>
            <p className="pb-8 text-center text-sm text-[#6B5D58]">Tap the circle to count</p>
          </div>,
          document.body
        )}

      {/* ===================== Settings ===================== */}
      {showSettings &&
        createPortal(
          <div className="fixed inset-0 z-[130] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Settings">
            <div className="absolute inset-0 animate-fadeIn bg-maroon-900/40 backdrop-blur-[2px]" onClick={() => setShowSettings(false)} />
            <div
              style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
              className="relative max-h-[90dvh] w-full animate-rise-in overflow-y-auto rounded-t-[28px] bg-white p-5 sm:max-w-sm sm:rounded-[28px] sm:p-6"
            >
              <div className="mb-5 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-maroon-900">Settings</h3>
                <button type="button" onClick={() => setShowSettings(false)} className="icon-btn" aria-label="Close">
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-5">
                <div>
                  <p className="text-sm font-semibold text-maroon-900">Daily goal</p>
                  <p className="mb-2 text-xs text-[#6B5D58]">Optional — choose what feels right for you</p>
                  <div className="flex flex-wrap gap-2">
                    {[0, 1, 2, 4, 8, 16].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => updateSettings({ goal: n })}
                        className={`h-10 rounded-xl px-4 text-sm font-semibold transition ${goal === n ? 'bg-saffron-100 text-saffron-800 ring-1 ring-saffron-300' : 'bg-sandal-50 text-maroon-800/75 ring-1 ring-sandal-200'}`}
                        style={{ minHeight: 0 }}
                      >
                        {n === 0 ? 'No goal' : n}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl bg-sandal-50 p-4 ring-1 ring-sandal-200">
                  {[
                    { key: 'vibrate' as const, label: 'Vibrate', Icon: Vibrate },
                    { key: 'sound' as const, label: 'Bell after each round', Icon: Bell },
                  ].map(({ key, label, Icon }) => (
                    <div key={key} className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2.5 text-sm font-medium text-maroon-900/80">
                        <Icon size={16} className="text-saffron-500" /> {label}
                      </span>
                      <Switch on={settings[key]} onChange={(v) => updateSettings({ [key]: v })} label={label} />
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  disabled={!hasCount && timeMs === 0}
                  className="flex w-full items-center gap-3 rounded-2xl bg-rose-50 p-3.5 text-left ring-1 ring-rose-200 transition active:scale-[0.99] disabled:opacity-40"
                  style={{ minHeight: 0 }}
                >
                  <RotateCcw size={18} className="shrink-0 text-rose-600" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-rose-700">Start again</span>
                    <span className="block text-xs text-rose-700/70">Clear the current count and timer</span>
                  </span>
                </button>

                <button type="button" onClick={() => setShowSettings(false)} className="btn w-full bg-gold-400 text-maroon-900 shadow-sm hover:bg-gold-500">
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ===================== Confirm start again ===================== */}
      {confirmReset &&
        createPortal(
          <div className="fixed inset-0 z-[160] flex items-center justify-center p-5" role="alertdialog" aria-modal="true" aria-label="Start again">
            <div className="absolute inset-0 animate-fadeIn bg-maroon-900/40 backdrop-blur-[2px]" onClick={() => setConfirmReset(false)} />
            <div className="relative w-full max-w-sm animate-scale-in rounded-[28px] bg-white p-6 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <RotateCcw size={22} />
              </span>
              <h3 className="mt-3 text-lg font-semibold text-maroon-900">Start again?</h3>
              <p className="mt-1.5 text-sm text-maroon-900/60">The current bead count and timer will be cleared. Rounds already saved stay in your history.</p>
              <div className="mt-5 flex gap-2">
                <button type="button" onClick={() => setConfirmReset(false)} className="btn-secondary flex-1">
                  Keep counting
                </button>
                <button type="button" onClick={reset} className="flex-1 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 ring-1 ring-rose-200 transition hover:bg-rose-100">
                  Start again
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ===================== Set the count ===================== */}
      {showPicker &&
        createPortal(
          <div className="fixed inset-0 z-[130] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Set the count">
            <div className="absolute inset-0 animate-fadeIn bg-maroon-900/40 backdrop-blur-[2px]" onClick={() => setShowPicker(false)} />
            <div style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }} className="relative w-full animate-rise-in rounded-t-[28px] bg-white p-5 sm:max-w-sm sm:rounded-[28px]">
              <div className="mb-1 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-maroon-900">Set your count</h3>
                <button type="button" onClick={() => setShowPicker(false)} className="icon-btn" aria-label="Close">
                  <X size={18} />
                </button>
              </div>
              <p className="mb-2 text-xs text-[#6B5D58]">Scroll to choose rounds and the bead you are on.</p>
              <WheelGroup>
                <Wheel
                  label="Rounds"
                  width={96}
                  options={Array.from({ length: 65 }, (_, i) => ({ value: String(savedToday + i), label: String(savedToday + i) }))}
                  value={String(todayTotal)}
                  onChange={(v) => {
                    const rounds = Math.max(Number(v) - savedTodayRef.current, 0);
                    setLive({ ...liveRef.current, rounds, laps: liveRef.current.laps.slice(0, rounds) });
                  }}
                />
                <span className="relative px-1 text-xl font-semibold text-[#6B5D58]">:</span>
                <Wheel
                  label="Beads"
                  width={96}
                  options={Array.from({ length: settings.perRound }, (_, i) => ({ value: String(i), label: String(i) }))}
                  value={String(live.beads)}
                  onChange={(v) => setLive({ ...liveRef.current, beads: Number(v) })}
                />
              </WheelGroup>
              <div className="mt-1 flex justify-around text-xs font-medium text-[#6B5D58]">
                <span>Rounds</span>
                <span>Beads</span>
              </div>
              <button type="button" onClick={() => setShowPicker(false)} className="btn mt-4 w-full bg-gold-400 text-maroon-900 shadow-sm hover:bg-gold-500">
                Done
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
