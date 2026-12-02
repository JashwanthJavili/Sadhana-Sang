import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

/** Shown to guests on Home: a light, readable invitation to create an account. */
const GuestJoinBanner: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { user } = useAuth();
  if (user?.uid !== 'guest') return null;
  return (
    <section className={`rounded-3xl bg-gradient-to-br from-brand-50 via-white to-sandal-100 p-5 shadow-soft ring-1 ring-sandal-200 sm:p-6 ${className}`}>
      <h2 className="text-[19px] font-semibold leading-snug text-maroon-900 sm:text-xl">Make your practice count</h2>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-maroon-900/70">Create a free account to keep your rounds, plans and journal safe.</p>
      <Link
        to="/signup"
        className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand-600 px-6 text-[15px] font-semibold text-white shadow-soft transition hover:bg-brand-700 active:scale-[0.98] sm:w-auto"
      >
        Join the community <ArrowRight size={17} />
      </Link>
    </section>
  );
};

export default GuestJoinBanner;
