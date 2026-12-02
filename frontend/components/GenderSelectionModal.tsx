import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';

interface GenderSelectionModalProps {
  isOpen: boolean;
  onComplete: (gender: 'male' | 'female') => void;
}

const GenderSelectionModal: React.FC<GenderSelectionModalProps> = ({ isOpen, onComplete }) => {
  const [gender, setGender] = useState<'male' | 'female' | null>(null);
  if (!isOpen) return null;

  const card = (g: 'male' | 'female', label: string) => (
    <button
      type="button"
      onClick={() => setGender(g)}
      aria-pressed={gender === g}
      className={`flex h-14 items-center justify-center gap-2 rounded-2xl border-2 text-[15px] font-semibold transition-all duration-200 ${
        gender === g ? 'border-brand-600 bg-brand-50 text-maroon-900 shadow-card' : 'border-sandal-200 bg-white text-maroon-900/75 hover:border-brand-300'
      }`}
    >
      {gender === g && <Check size={16} strokeWidth={3} className="text-brand-600" />}
      {label}
    </button>
  );

  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-5" role="dialog" aria-modal="true" aria-label="Select gender">
      <div className="absolute inset-0 animate-fadeIn bg-maroon-900/50 backdrop-blur-sm" />

      <div className="relative w-full max-w-sm animate-scale-in overflow-hidden rounded-[32px] bg-white shadow-lift">
        {/* Header */}
        <div className="relative overflow-hidden bg-gradient-to-br from-marigold-400 to-brand-500 px-6 pb-7 pt-7">
          <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/10" />
          <h2 className="relative text-2xl font-bold leading-tight text-white">What is your gender?</h2>
          <p className="relative mt-1 text-sm text-white/70">This helps us personalise your experience.</p>
        </div>

        {/* Body */}
        <div className="px-6 pb-5 pt-5">
          <div className="grid grid-cols-2 gap-3">
            {card('male', 'Male')}
            {card('female', 'Female')}
          </div>
          <button
            type="button"
            onClick={() => gender && onComplete(gender)}
            disabled={!gender}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-marigold-400 to-brand-500 py-3.5 text-[15px] font-semibold text-white shadow-lg transition active:scale-[0.99] disabled:opacity-50"
          >
            Continue
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default GenderSelectionModal;
