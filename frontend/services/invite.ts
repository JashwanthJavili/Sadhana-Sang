/** Invitations: one link and one message, used everywhere the app asks people to invite a friend. */

export const inviteLink = (uid?: string | null) => {
  const base = `https://sadhana-sang.web.app/#/signup`;
  return uid && uid !== 'guest' ? `${base}?ref=${encodeURIComponent(uid)}` : base;
};

export const inviteText = (link: string) =>
  `Hare Krishna! I use Sadhana Sang for my daily chanting and sadhana. It has a japa counter, a weekly planner, mantras with meanings and Ekadashi reminders, and it's free. Join me: ${link}`;

type Notify = { showSuccess: (t: string, m?: string) => void; showError: (t: string, m?: string) => void };

/** Opens the phone's share sheet, or copies the invitation where sharing is not available. */
export const shareInvite = async (uid: string | null | undefined, toast: Notify) => {
  const link = inviteLink(uid);
  const text = inviteText(link);
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Join me on Sadhana Sang', text });
      return;
    }
    await navigator.clipboard.writeText(text);
    toast.showSuccess('Invitation copied', 'Paste it in a message to your friend.');
  } catch (err: any) {
    if (err?.name === 'AbortError') return; // the person closed the share sheet
    try {
      await navigator.clipboard.writeText(text);
      toast.showSuccess('Invitation copied', 'Paste it in a message to your friend.');
    } catch {
      toast.showError('Could not share', 'Please try the WhatsApp button instead.');
    }
  }
};

export const inviteOnWhatsApp = (uid?: string | null) =>
  window.open(`https://wa.me/?text=${encodeURIComponent(inviteText(inviteLink(uid)))}`, '_blank', 'noopener,noreferrer');

/** A referral id from an invite link, or '' when it does not look like one */
export const cleanRef = (raw: string | null) => (raw && /^[A-Za-z0-9_-]{10,60}$/.test(raw) ? raw : '');
