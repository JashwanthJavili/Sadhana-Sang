import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';

/** Fire this event (e.g. from Settings) to replay the guide. */
export const START_GUIDE_EVENT = 'ss:start-guide';
export const startGuide = () => window.dispatchEvent(new CustomEvent(START_GUIDE_EVENT));
/** Fired when the guide finishes (Done or Esc). */
export const GUIDE_DONE_EVENT = 'ss:guide-done';

interface GroupItem {
  target: string; // matches data-tour="…" on a menu item
  label: string;
  text: string;
}

interface Step {
  /** one or more menu items highlighted together as a single section */
  targets: string[];
  title: string;
  text?: string;
  /** shown as a short list when a step covers several items */
  items?: GroupItem[];
  /** small closing line, shown on the last step only */
  note?: string;
}

const STEPS: Step[] = [
  { targets: ['menu'], title: 'Your menu', text: 'Everything in Sadhana Sang lives in this menu. Tap Next and we will open it for you.' },
  {
    targets: ['/chanting', '/planner', '/journal'],
    title: 'Your daily sadhana',
    items: [
      { target: '/chanting', label: 'Japa', text: 'Count your rounds of chanting' },
      { target: '/planner', label: 'Weekly Planner', text: 'Plan your practice for each day' },
      { target: '/journal', label: 'Journal', text: 'Write private reflections' },
    ],
  },
  {
    targets: ['/slokas', '/festivals'],
    title: 'Learn and remember',
    items: [
      { target: '/slokas', label: 'Mantras', text: 'Read prayers with their meaning' },
      { target: '/festivals', label: 'Calendar', text: 'Festival and Ekadashi dates' },
    ],
  },
  {
    targets: ['/chats', '/community', '/questions'],
    title: 'Your sangha',
    items: [
      { target: '/chats', label: 'Messages', text: 'Chat privately with people' },
      { target: '/community', label: 'Community', text: 'Find and connect with others' },
      { target: '/questions', label: 'Forum', text: 'Ask and answer questions' },
    ],
  },
];

type Box = { top: number; left: number; width: number; height: number };

/** The visible element for a target — the menu exists twice (desktop sidebar + mobile drawer). */
const findTarget = (target: string): HTMLElement | null => {
  const all = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`));
  return all.find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }) || null;
};

interface AppGuideProps {
  active: boolean;
  onClose: () => void;
  /** Menu paths this user can see (the menu button is added automatically when it exists) */
  available: string[];
  /** Called when the highlighted target changes, so the app can open or close the mobile menu */
  onStepChange?: (target: string) => void;
}

const AppGuide: React.FC<AppGuideProps> = ({ active, onClose, available, onStepChange }) => {
  const [steps, setSteps] = useState<Step[]>([]);
  const [ready, setReady] = useState(false);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [marks, setMarks] = useState<({ top: number; left: number } | null)[]>([]);
  const [finishing, setFinishing] = useState(false);
  const [vw, setVw] = useState(window.innerWidth);
  const [vh, setVh] = useState(window.innerHeight);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(170);
  useLayoutEffect(() => {
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  });

  // When the guide opens, wait for the menu to slide in, then keep only steps that exist for this user
  useEffect(() => {
    if (!active) return;
    setI(0);
    setFinishing(false);
    setBox(null);
    setReady(false);
    const hasMenuButton = !!findTarget('menu'); // only on phones / tablets
    const ok = (t: string) => (t === 'menu' ? hasMenuButton : available.includes(t));
    setSteps(
      STEPS.map((s) => ({ ...s, targets: s.targets.filter(ok), items: s.items?.filter((it) => ok(it.target)) })).filter((s) => s.targets.length > 0)
    );
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const step = steps[i];

  // Nothing to show for this person (every item locked or hidden): end quietly instead of hanging
  useEffect(() => {
    if (active && ready && steps.length === 0) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ready, steps.length]);

  const measure = useCallback(() => {
    setVw(window.innerWidth);
    setVh(window.innerHeight);
    if (!step) return;
    // one spotlight around every item of the step, so a section is lit as a whole
    const rects = step.targets.map(findTarget).filter(Boolean).map((el) => el!.getBoundingClientRect());
    if (!rects.length) return false;
    const pad = 6;
    const top = Math.min(...rects.map((r) => r.top)) - pad;
    const left = Math.min(...rects.map((r) => r.left)) - pad;
    const bottom = Math.max(...rects.map((r) => r.bottom)) + pad;
    const right = Math.max(...rects.map((r) => r.right)) + pad;
    setBox({ top, left, width: right - left, height: bottom - top });
    setMarks(step.items ? step.items.map((it) => findTarget(it.target)?.getBoundingClientRect()).map((r) => (r ? { top: r.top + r.height / 2, left: r.right - 14 } : null)) : []);
    return true;
  }, [step]);

  useLayoutEffect(() => {
    if (!active || !step) return;
    onStepChange?.(step.targets[0]);
    // The menu may still be sliding in — measure a few times until it settles
    let found = false;
    const timers = [0, 120, 350, 700, 1200].map((d) =>
      window.setTimeout(() => {
        findTarget(step.targets[0])?.scrollIntoView({ block: 'nearest' });
        if (measure()) found = true;
        // The target never appeared (e.g. the layout changed): move on rather than leave the guide stuck
        else if (d === 1200 && !found) setI((n) => (n < steps.length - 1 ? n + 1 : n));
      }, d)
    );
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      timers.forEach(window.clearTimeout);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, step, measure]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((n) => Math.min(n + 1, steps.length - 1));
      if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, steps.length, onClose]);

  // A soft goodbye instead of an abrupt cut: the spotlight fades, a short thank-you shows, then the guide closes itself
  useEffect(() => {
    if (!finishing) return;
    const t = window.setTimeout(onClose, 2100);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishing]);

  if (active && finishing) {
    return createPortal(
      <div data-guide className="fixed inset-0 z-[160] flex items-center justify-center p-6" role="dialog" aria-modal="true" aria-label="Tour complete" onClick={onClose}>
        <style>{`@keyframes guideBg { 0% { opacity: 0 } 15% { opacity: 1 } 80% { opacity: 1 } 100% { opacity: 0 } } @keyframes guideCard { 0% { opacity: 0; transform: translateY(10px) scale(.96) } 18% { opacity: 1; transform: none } 80% { opacity: 1; transform: none } 100% { opacity: 0; transform: translateY(-6px) } } @keyframes guideTick { from { transform: scale(.4); opacity: 0 } to { transform: scale(1); opacity: 1 } } @media (prefers-reduced-motion: reduce) { [data-guide], [data-guide] * { animation-duration: 1ms !important } }`}</style>
        <div className="absolute inset-0 bg-[rgba(20,10,5,0.45)]" style={{ animation: 'guideBg 2100ms ease forwards' }} />
        <div className="relative w-full max-w-[300px] rounded-3xl bg-white px-6 py-7 text-center shadow-[0_20px_50px_-15px_rgba(0,0,0,0.45)]" style={{ animation: 'guideCard 2100ms cubic-bezier(.22,1,.36,1) forwards' }}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700 ring-8 ring-brand-50/60" style={{ animation: 'guideTick 500ms cubic-bezier(.34,1.56,.64,1) 200ms both' }}>
            <Check size={24} strokeWidth={2.5} />
          </span>
          <p className="mt-4 text-lg font-semibold text-maroon-900">You are all set</p>
          <p className="mt-1 text-sm leading-relaxed text-maroon-900/65">Hare Krishna! Replay this tour any time from Settings.</p>
        </div>
      </div>,
      document.body
    );
  }

  if (!active || !step || !box) return null;

  const isLast = i === steps.length - 1;

  // Card placement: beside the item when there is room, otherwise below (or above) it
  const CARD_W = Math.min(300, vw - 32);
  const CARD_H = cardH;
  let cardTop: number;
  let cardLeft: number;
  if (box.left + box.width + 16 + CARD_W <= vw - 16) {
    cardLeft = box.left + box.width + 16;
    cardTop = Math.min(Math.max(box.top + box.height / 2 - CARD_H / 2, 16), vh - CARD_H - 16);
  } else {
    cardLeft = Math.min(Math.max(box.left, 16), vw - CARD_W - 16);
    const below = box.top + box.height + 12;
    if (below + CARD_H <= vh - 16) cardTop = below;
    else if (box.top - CARD_H - 12 >= 16) cardTop = box.top - CARD_H - 12;
    else cardTop = box.top + box.height / 2 < vh / 2 ? vh - CARD_H - 16 : 16; // no room beside it: pin to the far edge
  }

  const move = 'all 420ms cubic-bezier(.22,1,.36,1)';

  return createPortal(
    <div data-guide className="fixed inset-0 z-[160]" role="dialog" aria-modal="true" aria-label="App guide">
      <style>{`@keyframes guideIn { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } } @media (prefers-reduced-motion: reduce) { [data-guide], [data-guide] * { transition: none !important; animation: none !important } }`}</style>

      {/* Click shield — the app underneath stays still during the guide */}
      <div className="absolute inset-0" />

      {/* Spotlight: everything outside the highlighted item is dimmed */}
      <div
        className="pointer-events-none absolute rounded-xl ring-2 ring-white/90"
        style={{ ...box, transition: move, boxShadow: '0 0 0 9999px rgba(20,10,5,0.62)' }}
      />

      {/* marks on each item of a section, matching the list in the card */}
      {marks.map((m, n) =>
        m ? (
          <span
            key={`${i}-${n}`}
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow ring-2 ring-white"
            style={{ top: m.top, left: m.left, background: '#8C5D3A', animation: `guideIn 300ms ease-out ${n * 90}ms both` }}
          />
        ) : null
      )}

      {/* Card */}
      <div
        ref={cardRef}
        className="absolute rounded-2xl bg-white p-4 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.45)]"
        style={{ top: cardTop, left: cardLeft, width: CARD_W, transition: move }}
      >
        <div className="flex items-center gap-2">
          <span className="flex flex-1 gap-1" aria-hidden="true">
            {steps.map((_, n) => (
              <span key={n} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${n <= i ? 'bg-gradient-to-r from-brand-500 to-brand-500' : 'bg-sandal-200'}`} />
            ))}
          </span>
          <span className="shrink-0 text-xs font-medium text-maroon-900/55">{i + 1} of {steps.length}</span>
        </div>

        <div key={i} style={{ animation: 'guideIn 300ms ease-out both' }}>
          <p className="mt-1 text-[15px] font-semibold text-maroon-900">{step.title}</p>
          {step.text && <p className="mt-1 text-sm leading-relaxed text-maroon-900/65">{step.text}</p>}
          {step.items && (
            <ul className="mt-2.5 space-y-2.5">
              {step.items.map((it, n) => (
                <li key={it.target} className="flex items-start gap-2.5" style={{ animation: `guideIn 300ms ease-out ${n * 90}ms both` }}>
                  <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full" style={{ background: '#8C5D3A' }} aria-hidden="true" />
                  <span className="min-w-0 text-sm leading-snug">
                    <span className="block font-semibold text-maroon-900">{it.label}</span>
                    <span className="block text-maroon-900/60">{it.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
                  </div>

        <div className="mt-3.5 flex items-center gap-2">
          {!isLast && (
            <button type="button" onClick={onClose} className="h-9 rounded-full px-2 text-sm font-medium text-maroon-900/55 transition hover:text-maroon-900" style={{ minHeight: 0 }}>
              Skip
            </button>
          )}
          <span className="flex-1" />
          {i > 0 && (
            <button
              type="button"
              onClick={() => setI(i - 1)}
              className="h-9 rounded-full px-3.5 text-sm font-medium text-maroon-900/60 transition hover:bg-sandal-100"
              style={{ minHeight: 0 }}
            >
              Back
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={() => (isLast ? setFinishing(true) : setI(i + 1))}
            className="h-9 rounded-full bg-brand-600 px-4 text-sm font-semibold text-white transition hover:bg-brand-700 active:scale-95"
            style={{ minHeight: 0 }}
          >
            {isLast ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default AppGuide;
