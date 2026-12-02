import React from 'react';
import { useNavigate } from 'react-router-dom';

export type GuestFeature = 'devotees' | 'messages' | 'answers' | 'ask' | 'journal' | 'requests';

const COPY: Record<GuestFeature, { title: string; text: string }> = {
  devotees: { title: 'Meet people on the same path', text: 'Join to find people, see their profiles and connect with them.' },
  messages: { title: 'Your conversations live here', text: 'Join to chat privately with people you are connected to.' },
  answers: { title: 'Read the answers', text: 'Join to read what people have shared and add your own answer.' },
  ask: { title: 'Ask the community', text: 'Join to ask a question and get answers from people.' },
  journal: { title: 'Your private journal', text: 'Sign in to keep reflections that are saved safely and visible only to you.' },
  requests: { title: 'Connection requests', text: 'Sign in to see who would like to connect with you.' },
};

/*
 * Placeholder shapes only. Nothing here comes from the database: guests are never
 * signed in, so no profile, name or message can reach this page or the console.
 */
const FakeRow: React.FC<{ i: number; variant: GuestFeature }> = ({ i, variant }) => {
  const w1 = ['w-32', 'w-24', 'w-36', 'w-28', 'w-20'][i % 5];
  const w2 = ['w-48', 'w-40', 'w-56', 'w-44', 'w-36'][i % 5];
  if (variant === 'devotees') {
    return (
      <div className="flex flex-col items-center rounded-3xl bg-white p-5 shadow-soft ring-1 ring-sandal-200">
        <span className="h-16 w-16 rounded-full bg-gradient-to-br from-amber-100 to-sandal-200" />
        <span className={`mt-3 h-3.5 ${w1} rounded-full bg-maroon-900/15`} />
        <span className={`mt-2 h-2.5 ${w2} max-w-full rounded-full bg-maroon-900/10`} />
        <span className="mt-4 h-9 w-full rounded-xl bg-[#FAEFE1]" />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-sandal-200">
      <span className="h-12 w-12 shrink-0 rounded-full bg-gradient-to-br from-amber-100 to-sandal-200" />
      <span className="min-w-0 flex-1 space-y-2">
        <span className={`block h-3.5 ${w1} rounded-full bg-maroon-900/15`} />
        <span className={`block h-2.5 ${w2} max-w-full rounded-full bg-maroon-900/10`} />
      </span>
    </div>
  );
};

const GuestPreview: React.FC<{ feature: GuestFeature }> = ({ feature }) => {
  const navigate = useNavigate();
  const { title, text } = COPY[feature];
  const grid = feature === 'devotees';

  return (
    <div className="relative mx-auto w-full max-w-5xl">
      <div aria-hidden="true" className={`pointer-events-none select-none blur-[6px] ${grid ? 'grid grid-cols-2 gap-3 sm:grid-cols-3' : 'space-y-3'}`}>
        {Array.from({ length: grid ? 6 : 5 }).map((_, i) => (
          <FakeRow key={i} i={i} variant={feature} />
        ))}
      </div>

      <div className="absolute inset-0 flex items-start justify-center px-4 pt-10 sm:pt-16">
        <div className="w-full max-w-sm rounded-[28px] bg-white/95 p-6 text-center shadow-lift ring-1 ring-sandal-200 backdrop-blur">
          <h2 className="text-lg font-semibold text-maroon-900">{title}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-maroon-900/65">{text}</p>
          <button
            type="button"
            onClick={() => navigate('/signup')}
            className="mt-5 h-12 w-full rounded-2xl text-[15px] font-semibold text-white shadow-md transition active:scale-[0.99]"
            style={{ background: 'linear-gradient(90deg, #8C5D3A 0%, #6E482D 100%)', minHeight: 0 }}
          >
            Create free account
          </button>
          <p className="mt-3 text-sm text-[#6B5D58]">
            Already a member?{' '}
            <button type="button" onClick={() => navigate('/login')} className="font-semibold text-brand-700 underline-offset-4 hover:underline" style={{ minHeight: 0 }}>
              Sign in
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default GuestPreview;
