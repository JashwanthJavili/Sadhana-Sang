import React from 'react';
import { MessageCircle, Share2, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { inviteOnWhatsApp, shareInvite } from '../services/invite';

/** A small, friendly nudge to invite someone to the app. Hidden for guests. */
const InviteBanner: React.FC<{ variant?: 'card' | 'inline'; className?: string }> = ({ variant = 'card', className = '' }) => {
  const { user } = useAuth();
  const toast = useToast();
  if (!user || user.uid === 'guest') return null;

  const actions = (
    <div className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={() => inviteOnWhatsApp(user.uid)}
        aria-label="Invite on WhatsApp"
        title="Invite on WhatsApp"
        className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-brand-700 ring-1 ring-sandal-300 transition hover:bg-sandal-50 active:scale-95"
        style={{ minHeight: 0 }}
      >
        <MessageCircle size={18} />
      </button>
      <button
        type="button"
        onClick={() => shareInvite(user.uid, toast)}
        className="flex h-10 items-center gap-1.5 rounded-full bg-brand-600 px-4 text-sm font-semibold text-white shadow-soft transition hover:bg-brand-700 active:scale-95"
        style={{ minHeight: 0 }}
      >
        <Share2 size={15} /> Invite
      </button>
    </div>
  );

  if (variant === 'inline') {
    return (
      <div className={`flex flex-wrap items-center justify-between gap-3 border-t border-sandal-200 pt-4 ${className}`}>
        <p className="min-w-0 flex-1 text-sm text-maroon-900/70">Know someone who would enjoy this? Invite them to join.</p>
        {actions}
      </div>
    );
  }

  return (
    <section className={`flex flex-wrap items-center gap-3 rounded-2xl bg-gradient-to-br from-brand-50 via-white to-brand-100 p-4 ring-1 ring-sandal-200 ${className}`}>
      <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-brand-600 shadow-soft ring-1 ring-sandal-200 sm:flex">
        <Sparkles size={20} />
      </span>
      <div className="min-w-[12rem] flex-1">
        <p className="text-[15px] font-semibold leading-tight text-maroon-900">Welcome a friend to Sadhana Sang</p>
        <p className="mt-0.5 text-sm leading-snug text-maroon-900/65">Practice grows stronger together. Send them an invitation.</p>
      </div>
      {actions}
    </section>
  );
};

export default InviteBanner;
