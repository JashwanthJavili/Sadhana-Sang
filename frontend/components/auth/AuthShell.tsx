import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff } from 'lucide-react';

// @ts-ignore
import heroImage from '../../utils/Images/krishna-embrace.jpg';

export const friendlyError = (err: any): string => {
  switch (err?.code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return err?.message?.startsWith('A testing') ? err.message : 'An account already exists with this email. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'No connection. Check your internet and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in cancelled.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in window. Allow pop-ups and try again.';
    case 'auth/operation-not-allowed':
      return 'Email sign-in is not enabled yet.';
    case 'auth/unauthorized-domain':
      return `Add "${window.location.hostname}" to Firebase authorized domains.`;
    default:
      return err?.message || 'Something went wrong. Please try again.';
  }
};

export const inputCls =
  'block h-12 w-full rounded-xl border border-sandal-300 bg-white px-4 text-[15px] text-maroon-900 placeholder:text-[#7A6A64] transition duration-200 focus:border-[#F2912F] focus:outline-none focus:ring-1 focus:ring-[#F2912F]/60';
export const labelCls = 'mb-1.5 block text-[13px] font-semibold text-maroon-900/80';
export const primaryBtn =
  'flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gold-400 text-[15px] font-semibold text-maroon-900 shadow-soft transition duration-200 hover:bg-gold-500 active:scale-[0.99] disabled:opacity-60';
export const secondaryBtn =
  'flex h-12 items-center justify-center gap-2 rounded-xl border border-sandal-300 bg-white text-sm font-semibold text-maroon-900 transition duration-200 hover:bg-sandal-50 active:scale-[0.99] disabled:opacity-60';

export const ErrorNote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div role="alert" className="flex animate-fadeIn items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-3 text-sm text-rose-800 ring-1 ring-rose-200">
    <AlertCircle size={16} className="mt-0.5 shrink-0" /> <span>{children}</span>
  </div>
);

export const InfoNote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div role="status" className="flex animate-fadeIn items-start gap-2 rounded-xl bg-brand-50 px-3.5 py-3 text-sm text-brand-800 ring-1 ring-brand-200">
    <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> <span>{children}</span>
  </div>
);

export const PasswordField: React.FC<{
  id?: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  placeholder?: string;
}> = ({ id, value, onChange, autoComplete, placeholder = 'Password' }) => {
  const [show, setShow] = React.useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputCls} pr-12`}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B5D58] transition hover:bg-sandal-100 hover:text-maroon-700"
        aria-label={show ? 'Hide password' : 'Show password'}
        style={{ minHeight: 0 }}
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
};

/** Goes back to the previous screen, or Home when the page was opened directly */
const BackButton: React.FC = () => {
  const navigate = useNavigate();
  return (
    <div className="px-3 pt-3 sm:px-5">
      <button
        type="button"
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
        className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-maroon-900/75 transition hover:bg-sandal-100 hover:text-maroon-900"
        style={{ minHeight: 0 }}
      >
        <ArrowLeft size={17} /> Back
      </button>
    </div>
  );
};

/** Shared frame for the sign-in and create-account pages: hero image on large screens, one card on the right */
const AuthShell: React.FC<{ children: React.ReactNode; wide?: boolean; bare?: boolean }> = ({ children, wide, bare }) => (
  <div className="min-h-screen bg-sandal-100 lg:grid lg:grid-cols-[1fr_1.1fr]">
    <section className="relative hidden lg:block lg:h-screen lg:p-4">
      <div className="relative h-full overflow-hidden rounded-[2rem]">
        <img src={heroImage} alt="Sri Krishna with His friends" className="absolute inset-0 h-full w-full object-cover object-[50%_22%]" />
        <div className="absolute inset-0 bg-gradient-to-t from-maroon-900/75 via-maroon-900/10 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 px-12 pb-12">
          <p className="font-elegant text-5xl font-semibold text-sandal-50">Sadhana Sang</p>
          <p className="mt-2 max-w-sm font-elegant text-xl italic leading-snug text-sandal-200/90">
            A sacred space to practise, learn, reflect, and grow together on the path of devotion.
          </p>
        </div>
      </div>
    </section>

    <section className="flex justify-center px-4 py-8 lg:px-14">
      <div className={`h-fit w-full ${wide ? 'max-w-[460px]' : 'max-w-[420px]'} animate-rise-in overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-sandal-200 lg:my-auto`}>
        {!bare && (
        <div className="bg-gradient-to-br from-brand-50 via-white to-brand-100 px-6 pb-5 pt-7 text-center sm:px-8">
          <img src="/logo.png" alt="" aria-hidden="true" className="mx-auto mb-2 h-20 w-20 rounded-full object-cover shadow-soft ring-1 ring-sandal-200" />
          <p className="font-elegant text-3xl font-semibold text-maroon-900">Sadhana Sang</p>
        </div>
        )}
        {bare && <BackButton />}
        <div className={`px-6 pb-7 sm:px-8 ${bare ? 'pt-1' : 'pt-5'}`}>{children}</div>
      </div>
    </section>
  </div>
);

export default AuthShell;
