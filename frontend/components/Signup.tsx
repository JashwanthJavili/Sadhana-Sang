import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, CalendarDays, Check, Loader2, NotebookPen, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import AuthShell, { ErrorNote, PasswordField, friendlyError, inputCls, labelCls, primaryBtn } from './auth/AuthShell';
import { cleanRef } from '../services/invite';
import { isRegistrationDryRun, isSharedTestEmail } from '../services/testAccounts';
import { useToast } from '../contexts/ToastContext';

const DURATIONS = ['Just starting', 'Less than 1 year', '1–5 years', 'More than 5 years'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const Section: React.FC<{ title: string; hint?: string; children: React.ReactNode }> = ({ title, hint, children }) => (
  <fieldset className="space-y-3">
    <legend className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-700">{title}</legend>
    {hint && <p className="-mt-1 text-xs text-maroon-900/55">{hint}</p>}
    {children}
  </fieldset>
);

const Signup: React.FC = () => {
  const { signUpWithEmail } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const invitedBy = cleanRef(params.get('ref'));

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | null>(null);
  const [guruName, setGuruName] = useState('');
  const [temple, setTemple] = useState('');
  const [duration, setDuration] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const fail = (msg: string, id?: string) => {
      setError(msg);
      if (id) document.getElementById(id)?.focus();
    };
    if (!name.trim()) return fail('Please tell us your name.', 'su-name');
    if (!EMAIL_RE.test(email.trim())) return fail('Please enter a valid email address.', 'su-email');
    if (!gender) return fail('Please select your gender.');
    if (password.length < 6) return fail('Choose a password with at least 6 characters.', 'su-password');

    setError(null);
    setBusy(true);
    try {
      const result = await signUpWithEmail(name, email, password, {
        userName: name.trim(),
        gender,
        guruName: guruName.trim() || 'N/A',
        iskconCenter: temple.trim() || 'N/A',
        practiceDuration: duration || undefined,
        ...(invitedBy ? { referralSource: 'Another member', referredBy: invitedBy } : {}),
      });
      if (result === 'dry-run') {
        toast.showSuccess('Test registration complete', 'Nothing was saved. This was only a dry run.');
        window.dispatchEvent(new CustomEvent('ss:ask-tour'));
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(friendlyError(err));
      setBusy(false);
    }
  };

  const genderCard = (g: 'male' | 'female', label: string) => (
    <button
      type="button"
      onClick={() => setGender(g)}
      aria-pressed={gender === g}
      className={`flex h-12 items-center justify-center gap-2 rounded-xl border text-[15px] font-semibold transition-all duration-200 active:scale-[0.99] ${
        gender === g ? 'border-[#8C5D3A] bg-[#FDF8F2] text-maroon-900 ring-2 ring-[#D6A878]/40' : 'border-sandal-300 bg-white text-maroon-900/75 hover:border-[#D6A878]'
      }`}
      style={{ minHeight: 0 }}
    >
      {gender === g && <Check size={16} strokeWidth={3} className="text-[#6E482D]" />}
      {label}
    </button>
  );

  const isTest = isSharedTestEmail(email);
  const isDry = isRegistrationDryRun(email);

  return (
    <AuthShell wide>
      <h1 className="text-2xl font-bold text-maroon-900">Create your account</h1>
      <p className="mt-1 text-sm text-maroon-900/60">Join a community that practises together.</p>

      {invitedBy && (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-brand-50 px-3.5 py-2.5 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
          <Sparkles size={16} className="shrink-0" /> A friend invited you. Welcome!
        </p>
      )}

      <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-2 text-[13px] text-maroon-900/75">
        {[
          [Check, 'Japa counter'],
          [CalendarDays, 'Weekly planner'],
          [BookOpen, 'Mantras with meaning'],
          [NotebookPen, 'Private journal'],
        ].map(([Icon, label]: any) => (
          <li key={label} className="flex items-center gap-2">
            <Icon size={15} className="shrink-0 text-brand-600" /> {label}
          </li>
        ))}
      </ul>

      <form onSubmit={submit} className="mt-6 space-y-6" noValidate>
        <Section title="About you">
          <div>
            <label htmlFor="su-name" className={labelCls}>Your name</label>
            <input id="su-name" maxLength={60} type="text" autoComplete="name" placeholder="How should we call you?" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="su-email" className={labelCls}>Email</label>
            <input id="su-email" maxLength={120} type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
            <p className="mt-1.5 text-xs text-maroon-900/55">This is used to access your account later.</p>
            {isTest && <p className="mt-1 text-xs font-medium text-brand-700">Testing email: your name above becomes this profile's login name.</p>}
            {isDry && <p className="mt-1 text-xs font-medium text-brand-700">Registration test: nothing will be created or saved.</p>}
          </div>
          <div>
            <span className={labelCls}>Gender</span>
            <div className="grid grid-cols-2 gap-2.5">
              {genderCard('male', 'Male')}
              {genderCard('female', 'Female')}
            </div>
          </div>
        </Section>

        <Section title="Your path" hint="Optional. You can skip any of these.">
          <div>
            <label htmlFor="su-guru" className={labelCls}>Spiritual guide</label>
            <input id="su-guru" maxLength={80} type="text" placeholder="Your guru's name" value={guruName} onChange={(e) => setGuruName(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="su-temple" className={labelCls}>Temple</label>
            <input id="su-temple" maxLength={100} type="text" placeholder="Temple name and location" value={temple} onChange={(e) => setTemple(e.target.value)} className={inputCls} />
          </div>
          <div>
            <span className={labelCls}>How long have you been practising?</span>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={duration === d}
                  onClick={() => setDuration(duration === d ? null : d)}
                  className={`rounded-full border px-3.5 py-2 text-sm font-medium transition active:scale-[0.98] ${
                    duration === d ? 'border-[#8C5D3A] bg-[#FDF8F2] text-maroon-900' : 'border-sandal-300 bg-white text-maroon-900/75 hover:border-[#D6A878]'
                  }`}
                  style={{ minHeight: 0 }}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </Section>

        <Section title="Secure your account">
          <PasswordField id="su-password" value={password} onChange={setPassword} autoComplete="new-password" placeholder="Create a password (6+ characters)" />
        </Section>

        {error && <ErrorNote>{error}</ErrorNote>}

        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy && <Loader2 size={18} className="animate-spin" />}
          {busy ? 'Creating your account…' : 'Create my account'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-maroon-900/70">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-brand-700 underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
};

export default Signup;
