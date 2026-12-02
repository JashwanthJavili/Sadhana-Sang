import React from 'react';
import { createPortal } from 'react-dom';
import { Compass } from 'lucide-react';

/** One calm question on the first sign-in: would you like a guided tour? */
const TourPrompt: React.FC<{ open: boolean; name?: string; onAnswer: (wantsTour: boolean) => void }> = ({ open, name, onAnswer }) => {
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-5" role="dialog" aria-modal="true" aria-label="Guided tour">
      <div className="absolute inset-0 animate-fadeIn bg-maroon-900/40 backdrop-blur-sm" />
      <div className="relative w-full max-w-sm animate-scale-in rounded-[28px] bg-white p-6 text-center shadow-lift">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <Compass size={26} />
        </span>
        <h2 className="mt-4 text-xl font-bold text-maroon-900">Welcome{name ? `, ${name}` : ''}</h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-maroon-900/70">Would you like a quick tour of the app? It takes under a minute.</p>
        <div className="mt-6 grid gap-2">
          <button
            type="button"
            onClick={() => onAnswer(true)}
            autoFocus
            className="flex h-12 items-center justify-center rounded-xl bg-brand-600 text-[15px] font-semibold text-white shadow-soft transition hover:bg-brand-700 active:scale-[0.99]"
          >
            Yes, show me around
          </button>
          <button
            type="button"
            onClick={() => onAnswer(false)}
            className="flex h-11 items-center justify-center rounded-xl text-sm font-semibold text-[#6B5D58] transition hover:bg-sandal-50 active:scale-[0.99]"
          >
            No thanks, I'll explore
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default TourPrompt;
