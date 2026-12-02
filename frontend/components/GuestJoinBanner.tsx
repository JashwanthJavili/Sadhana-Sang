import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

/** Shown to guests on Home: a light, readable invitation to create an account. */
const GuestJoinBanner: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { user } = useAuth();
  if (user?.uid !== 'guest') return null;
  return (
    <section className={`rounded-3xl bg-gradient-to-br from-[#FFF1E0] via-white to-[#FFE6C9] p-4 shadow-soft ring-1 ring-[#F7CFA0] sm:p-5 ${className}`}>
      <h2 className="text-base font-semibold leading-snug text-maroon-900 sm:text-lg">Keep your spiritual journey with you</h2>
      <p className="mt-0.5 max-w-md text-[13px] leading-snug text-maroon-900/70">Save your progress and access it across devices.</p>
      <Link
        to="/signup"
        className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gold-400 px-6 text-[15px] font-semibold text-maroon-900 shadow-soft transition hover:bg-gold-500 active:scale-[0.98] sm:w-auto"
      >
        Create free account <ArrowRight size={17} />
      </Link>
      <p className="mt-2 text-[13px] text-maroon-900/70">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[#B45309] hover:underline">
          Sign in
        </Link>
      </p>
    </section>
  );
};

export default GuestJoinBanner;
