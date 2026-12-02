import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Smartphone, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const perks = [
  { icon: ShieldCheck, text: 'Progress saved' },
  { icon: Smartphone, text: 'Every device' },
  { icon: Users, text: 'Join the community' },
];

/** Shown to guests on Home: what they gain by creating an account. */
const GuestJoinBanner: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { user } = useAuth();
  if (user?.uid !== 'guest') return null;
  return (
    <section className={`relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-[#5E3C26] p-5 text-white shadow-card sm:p-6 ${className}`}>
      {/* soft decorative glow */}
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
      <span aria-hidden className="pointer-events-none absolute -bottom-16 -left-8 h-36 w-36 rounded-full bg-marigold-400/20 blur-2xl" />

      <div className="relative">
        <h2 className="text-[19px] font-semibold leading-snug sm:text-xl">Make your practice count</h2>
        <p className="mt-1 max-w-md text-sm leading-relaxed text-white/80">Create a free account to keep your rounds, plans and journal safe.</p>

        <ul className="mt-3.5 flex flex-wrap gap-2">
          {perks.map(({ icon: Icon, text }) => (
            <li key={text} className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium text-white/90 ring-1 ring-white/15">
              <Icon size={14} className="shrink-0" /> {text}
            </li>
          ))}
        </ul>

        <Link
          to="/signup"
          className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-brand-800 shadow-soft transition hover:bg-sandal-50 active:scale-[0.98] sm:w-auto"
        >
          Create free account <ArrowRight size={17} />
        </Link>
      </div>
    </section>
  );
};

export default GuestJoinBanner;
