import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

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
  /** shown as a short numbered list when a step covers several items */
  items?: GroupItem[];
}

const STEPS: Step[] = [
  { targets: ['menu'], title: 'Your menu', text: 'Everything in Sadhana Sang lives here. Tap Next and we will open it for you.' },
  {
    targets: ['/chanting', '/planner', '/journal'],
    title: 'Your daily sadhana',
    items: [
      { target: '/chanting', label: 'Japa Counter', text: 'Count your rounds' },
      { target: '/planner', label: 'Weekly Planner', text: 'Plan each day of the week' },
      { target: '/journal', label: 'Journal', text: 'Private reflections' },
    ],
  },
  {
    targets: ['/slokas', '/festivals'],
    title: 'Learn and remember',
    items: [
      { target: '/slokas', label: 'Mantras & Kirtans', text: 'Prayers in many languages' },
      { target: '/festivals', label: 'Vaishnava Calendar', text: 'Festivals and Ekadashis' },
    ],
  },
  {
    targets: ['/chats', '/community'],
    title: 'Your sangha',
    items: [
      { target: '/chats', label: 'Messages', text: 'Private chats with devotees' },
      { target: '/community', label: 'Devotees', text: 'Find and connect' },
    ],
  },
  { targets: ['/questions'], title: 'Forum', text: 'Ask spiritual questions and read answers from the community.' },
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
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [marks, setMarks] = useState<({ top: number; left: number } | null)[]>([]);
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
    setBox(null);
    const hasMenuButton = !!findTarget('menu'); // only on phones / tablets
    setSteps(
      STEPS.map((s) => ({ ...s, targets: s.targets.filter((t) => (t === 'menu' ? hasMenuButton : available.includes(t))) })).filter((s) => s.targets.length > 0)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const step = steps[i];

  const measure = useCallback(() => {
    setVw(window.innerWidth);
    setVh(window.innerHeight);
    if (!step) return;
    // one spotlight around every item of the step, so a section is lit as a whole
    const rects = step.targets.map(findTarget).filter(Boolean).map((el) => el!.getBoundingClientRect());
    if (!rects.length) return;
    const pad = 6;
    const top = Math.min(...rects.map((r) => r.top)) - pad;
    const left = Math.min(...rects.map((r) => r.left)) - pad;
    const bottom = Math.max(...rects.map((r) => r.bottom)) + pad;
    const right = Math.max(...rects.map((r) => r.right)) + pad;
    setBox({ top, left, width: right - left, height: bottom - top });
    setMarks(step.items ? step.items.map((it) => findTarget(it.target)?.getBoundingClientRect()).map((r) => (r ? { top: r.top + r.height / 2, left: r.right - 14 } : null)) : []);
  }, [step]);

  useLayoutEffect(() => {
    if (!active || !step) return;
    onStepChange?.(step.targets[0]);
    // The menu may still be sliding in — measure a few times until it settles
    const timers = [0, 120, 350, 700].map((d) =>
      window.setTimeout(() => {
        findTarget(step.targets[0])?.scrollIntoView({ block: 'nearest' });
        measure();
      }, d)
    );
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      timers.forEach(window.clearTimeout);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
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
    cardTop = box.top + box.height + 12 + CARD_H < vh - 16 ? box.top + box.height + 12 : Math.max(box.top - CARD_H - 16, 16);
  }

  const move = 'all 420ms cubic-bezier(.22,1,.36,1)';

  return createPortal(
    <div className="fixed inset-0 z-[160]" role="dialog" aria-modal="true" aria-label="App guide">
      <style>{`@keyframes guideIn { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }`}</style>

      {/* Click shield — the app underneath stays still during the guide */}
      <div className="absolute inset-0" />

      {/* Spotlight: everything outside the highlighted item is dimmed */}
      <div
        className="pointer-events-none absolute rounded-xl ring-2 ring-white/90"
        style={{ ...box, transition: move, boxShadow: '0 0 0 9999px rgba(20,10,5,0.62)' }}
      />

      {/* numbered marks on each item of a section, matching the list in the card */}
      {marks.map((m, n) =>
        m ? (
          <span
            key={`${i}-${n}`}
            className="pointer-events-none absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[11px] font-bold text-maroon-900 shadow"
            style={{ top: m.top, left: m.left, background: '#F5CB5C', animation: `guideIn 300ms ease-out ${n * 90}ms both` }}
          >
            {n + 1}
          </span>
        ) : null
      )}

      {/* Card */}
      <div
        ref={cardRef}
        className="absolute rounded-2xl bg-white p-4 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.45)]"
        style={{ top: cardTop, left: cardLeft, width: CARD_W, transition: move }}
      >
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-brand-700/70">
            {i + 1} of {steps.length}
          </span>
          <span className="flex flex-1 gap-1" aria-hidden="true">
            {steps.map((_, n) => (
              <span key={n} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${n <= i ? 'bg-gradient-to-r from-teal-500 to-emerald-500' : 'bg-sandal-200'}`} />
            ))}
          </span>
        </div>

        <div key={i} style={{ animation: 'guideIn 300ms ease-out both' }}>
          <p className="mt-1 text-[15px] font-semibold text-maroon-900">{step.title}</p>
          {step.text && <p className="mt-1 text-sm leading-relaxed text-maroon-900/65">{step.text}</p>}
          {step.items && (
            <ol className="mt-2.5 space-y-2">
              {step.items.map((it, n) => (
                <li key={it.target} className="flex items-center gap-2.5" style={{ animation: `guideIn 300ms ease-out ${n * 90}ms both` }}>
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-maroon-900" style={{ background: '#F5CB5C' }}>
                    {n + 1}
                  </span>
                  <span className="min-w-0 text-sm leading-tight">
                    <span className="font-semibold text-maroon-900">{it.label}</span>
                    <span className="text-maroon-900/55"> · {it.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="mt-3.5 flex items-center justify-end gap-2">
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
            onClick={() => (isLast ? onClose() : setI(i + 1))}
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
