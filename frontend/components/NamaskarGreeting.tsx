import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight } from 'lucide-react';

interface NamaskarGreetingProps {
  open: boolean;
  name?: string;
  onClose: () => void;
}

const GOLD = '#F5CB5C';
const GOLD_DARK = '#E5AE2F';

/** Welcome card shown once, after a new devotee finishes the app guide.  */
const NamaskarGreeting: React.FC<NamaskarGreetingProps> = ({ open, name, onClose }) => {
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLeaving(false);
    const t = window.setTimeout(() => setShown(true), 30);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!open) return null;

  const close = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => setShown(false), 650);
    window.setTimeout(onClose, 1100);
  };

  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-5" role="dialog" aria-modal="true" aria-label="Welcome">
      <div className={`absolute inset-0 bg-maroon-900/40 backdrop-blur-sm transition-opacity duration-500 ${shown ? 'opacity-100' : 'opacity-0'}`} />

      <div
        className={`relative w-full max-w-sm transition-all duration-700 ease-out ${
          shown ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-3 scale-95 opacity-0'
        }`}
      >
        <div className="overflow-hidden rounded-[32px] bg-white shadow-lift">
          <div className="relative overflow-hidden px-6 pb-7 pt-8 text-center" style={{ background: 'linear-gradient(135deg, #FFF6D6 0%, #FFE9A0 100%)' }}>
            <div className="halo-breathe pointer-events-none absolute left-1/2 top-0 -ml-24 h-48 w-48 rounded-full bg-white/40 blur-2xl" />
            <h1 className="soft-reveal relative font-serif text-3xl font-bold text-maroon-900">Welcome{name ? `, ${name}` : ''}</h1>
            <p className="soft-reveal relative mt-1 text-sm font-medium text-maroon-900/65" style={{ animationDelay: '0.3s' }}>
              We are so glad you are here
            </p>
          </div>

          <div className="space-y-4 px-6 pb-6 pt-5 text-center">
            <p className="soft-reveal text-[15px] leading-relaxed text-maroon-900/75" style={{ animationDelay: '0.5s' }}>
              Sadhana Sang is a quiet place to keep your daily practice, learn from scripture and walk together with devotees who share your path.
            </p>
            <p className="soft-reveal text-[15px] leading-relaxed text-maroon-900/75" style={{ animationDelay: '0.7s' }}>
              Start small, stay steady, and let each day carry you a little closer to Krishna.
            </p>
            <button
              type="button"
              onClick={close}
              className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold text-maroon-900 shadow-md transition active:scale-[0.99]"
              style={{ background: `linear-gradient(90deg, ${GOLD} 0%, ${GOLD_DARK} 100%)` }}
            >
              Begin your journey <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default NamaskarGreeting;
