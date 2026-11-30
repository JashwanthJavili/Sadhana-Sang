import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
// @ts-ignore
import maleAvatar from '../utils/Images/avatar-male.png';
// @ts-ignore
import femaleAvatar from '../utils/Images/avatar-female.png';

export interface OnboardingData {
  userName: string;
  gender: 'male' | 'female';
  guruName: string;
  iskconCenter: string;
  city?: string;
  practiceDuration?: string;
  dailyRoundsGoal?: number | null;
  initiationStatus?: string;
  referralSource?: string;
  referredBy?: string;
  seeking?: string[];
  sankalpa?: string;
}

interface OnboardingModalProps {
  isOpen: boolean;
  onComplete: (data: OnboardingData) => void;
  prefillName?: string;
}

const TOTAL = 6;

const DURATIONS = ['Just starting', 'Less than 1 year', '1–5 years', 'More than 5 years'];
export const REFERRAL_SOURCES = ['A devotee', 'My temple', 'A friend or family', 'Social media', 'Found it myself'];
export const SEEKING = [
  'Steady daily chanting',
  'More discipline in my day',
  'Peace of mind',
  'Good devotee association',
  'Deeper study of scripture',
  'Becoming a more responsible person',
  'Serving others with love',
  'Overcoming bad habits',
];

// Soft gold palette — gentle on the eyes
const GOLD = '#F5CB5C';
const GOLD_DARK = '#E5AE2F';

const input =
  'block w-full rounded-2xl border border-sandal-300 bg-white px-4 py-3.5 text-base text-maroon-900 placeholder:text-maroon-900/30 transition focus:border-[#F0C24B] focus:outline-none focus:ring-4 focus:ring-[#F5D77A]/30';

const OnboardingModal: React.FC<OnboardingModalProps> = ({ isOpen, onComplete, prefillName }) => {
  const [step, setStep] = useState(1);
  const [userName, setUserName] = useState(prefillName || '');
  const [gender, setGender] = useState<'male' | 'female' | null>(null);
  const [guruName, setGuruName] = useState('');
  const [iskconCenter, setIskconCenter] = useState('');
  const [duration, setDuration] = useState<string | null>(null);
  const [seeking, setSeeking] = useState<string[]>([]);
  const [sankalpa, setSankalpa] = useState('');

  // The name from sign-in can arrive after this component mounted — fill it in
  // as soon as it is known, unless the user has already typed something.
  const touchedName = React.useRef(false);
  useEffect(() => {
    if (prefillName && !touchedName.current) setUserName(prefillName);
  }, [prefillName, isOpen]);

  // Height taken by the on-screen keyboard, so the buttons below the field can scroll above it
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!isOpen || !vv) return;
    const update = () => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [isOpen]);
  // When the keyboard opens, bring the whole card (field, Continue, Skip) into view
  const cardRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (kb > 0) window.setTimeout(() => cardRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }), 80);
  }, [kb, step]);

  if (!isOpen) return null;

  const canProceed = step === 1 ? userName.trim().length > 0 : step === 2 ? gender !== null : true;
  const optionalStep = step >= 3;

  const finish = () => {
    if (!gender) return;
    onComplete({
      userName: userName.trim(),
      gender,
      guruName: guruName.trim() || 'N/A',
      iskconCenter: iskconCenter.trim() || 'N/A',
      practiceDuration: duration || undefined,
      seeking: seeking.length ? seeking : undefined,
      sankalpa: sankalpa.trim() || undefined,
    });
  };

  const next = () => {
    if (!canProceed) return;
    if (step < TOTAL) setStep(step + 1);
    else finish();
  };

  // Skip: leave this step's answer empty and move on
  const skip = () => {
    if (step === 3) setGuruName('');
    if (step === 4) setIskconCenter('');
    if (step === 5) setDuration(null);
    if (step === 6) {
      setSeeking([]);
      setSankalpa('');
    }
    if (step < TOTAL) setStep(step + 1);
    else finish();
  };

  const toggleSeeking = (s: string) => setSeeking((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  const titles = [
    'What should we call you?',
    'How may we address you?',
    'Who is your spiritual guide?',
    'Are you connected to a temple?',
    'How long have you been practising?',
    'What do you hope to gain?',
  ];
  const pill = (label: string, selected: boolean, onClick: () => void) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex min-h-[48px] items-center justify-between rounded-2xl border-2 px-4 py-2.5 text-left text-[15px] font-semibold transition-all duration-200 active:scale-[0.99] ${
        selected ? 'border-[#F0C24B] bg-[#FFF8DC] text-maroon-900 shadow-card' : 'border-sandal-200 bg-white text-maroon-900/80 hover:border-[#F5D77A]'
      }`}
    >
      {label}
      {selected && (
        <span className="ml-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-maroon-900" style={{ background: GOLD_DARK }}>
          <Check size={14} strokeWidth={3} />
        </span>
      )}
    </button>
  );

  const genderCard = (g: 'male' | 'female', label: string, honorific: string, img: string) => (
    <button
      type="button"
      onClick={() => setGender(g)}
      aria-pressed={gender === g}
      className={`relative flex flex-col items-center rounded-3xl border-2 px-3 pb-4 pt-5 transition-all duration-200 ${
        gender === g ? 'border-[#F0C24B] bg-[#FFF8DC] shadow-card' : 'border-sandal-200 bg-white hover:border-[#F5D77A]'
      }`}
    >
      <img src={img} alt="" className="h-24 w-24 rounded-full" draggable={false} />
      <span className="mt-3 text-[15px] font-semibold text-maroon-900">{label}</span>
      <span className="text-xs text-maroon-900/50">{honorific}</span>
      {gender === g && (
        <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full text-maroon-900" style={{ background: GOLD_DARK }}>
          <Check size={14} strokeWidth={3} />
        </span>
      )}
    </button>
  );

  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-start justify-center overflow-y-auto p-5 pt-[5dvh]" style={{ paddingBottom: kb + 20 }} role="dialog" aria-modal="true" aria-label="Set up your profile">
      <div className="absolute inset-0 animate-fadeIn bg-maroon-900/50 backdrop-blur-sm" />

      <div ref={cardRef} className="relative w-full max-w-sm animate-scale-in overflow-hidden rounded-[32px] bg-white shadow-lift">
        <div className="relative overflow-hidden px-6 pb-8 pt-7" style={{ background: 'linear-gradient(135deg, #FFF6D6 0%, #FFE9A0 100%)' }}>
          <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/30" />

          <div className="relative flex items-center justify-between text-xs font-semibold text-maroon-900/60">
            <span>Set up your profile</span>
            <span>
              {step} / {TOTAL}
            </span>
          </div>
          <div className="relative mt-2.5 h-1.5 overflow-hidden rounded-full bg-maroon-900/10">
            <div className="h-full rounded-full transition-all duration-500 ease-out" style={{ width: `${(step / TOTAL) * 100}%`, background: GOLD_DARK }} />
          </div>

          <h2 key={step} className="relative mt-5 animate-fadeIn text-2xl font-bold leading-tight text-maroon-900">
            {titles[step - 1]}
          </h2>
        </div>

        <div className="px-6 pb-5 pt-5">
          <div key={`f${step}`} className="animate-fadeIn">
            {step === 1 && (
              <input
                type="text"
                value={userName}
                onChange={(e) => {
                  touchedName.current = true;
                  setUserName(e.target.value);
                }}
                placeholder="Enter your name"
                className={input}
                autoFocus
                autoComplete="name"
                onKeyDown={(e) => e.key === 'Enter' && next()}
              />
            )}
            {step === 2 && (
              <div className="grid grid-cols-2 gap-3">
                {genderCard('male', 'Male', 'Prabhuji', maleAvatar)}
                {genderCard('female', 'Female', 'Mataji', femaleAvatar)}
              </div>
            )}
            {step === 3 && (
              <input type="text" value={guruName} onChange={(e) => setGuruName(e.target.value)} placeholder="Enter your spiritual guide's name" className={input} autoFocus onKeyDown={(e) => e.key === 'Enter' && next()} />
            )}
            {step === 4 && (
              <input type="text" value={iskconCenter} onChange={(e) => setIskconCenter(e.target.value)} placeholder="Enter temple name and location" className={input} autoFocus onKeyDown={(e) => e.key === 'Enter' && next()} />
            )}
            {step === 5 && <div className="grid gap-2.5">{DURATIONS.map((d) => pill(d, duration === d, () => setDuration(d)))}</div>}
            {step === 6 && (
              <div className="grid gap-2.5">
                {SEEKING.map((s) => pill(s, seeking.includes(s), () => toggleSeeking(s)))}
                <textarea
                  value={sankalpa}
                  onChange={(e) => setSankalpa(e.target.value)}
                  placeholder="Anything else you hope for? (optional)"
                  rows={2}
                  maxLength={200}
                  className={`${input} resize-none`}
                />
              </div>
            )}
          </div>

          <div className="mt-5 flex gap-2">
            {step > 1 && (
              <button type="button" onClick={() => setStep(step - 1)} className="btn-secondary px-4" aria-label="Back">
                <ArrowLeft size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={next}
              disabled={!canProceed}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold text-maroon-900 shadow-md transition active:scale-[0.99] disabled:opacity-50"
              style={{ background: `linear-gradient(90deg, ${GOLD} 0%, ${GOLD_DARK} 100%)` }}
            >
              {step === TOTAL ? 'Submit & continue' : 'Continue'}
              {step < TOTAL && <ArrowRight size={18} />}
            </button>
          </div>
          {optionalStep && (
            <button type="button" onClick={skip} className="mt-3 w-full py-1.5 text-sm font-medium text-maroon-900/55 transition hover:text-maroon-900">
              Skip this question
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default OnboardingModal;
