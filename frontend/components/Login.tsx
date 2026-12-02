import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import AuthShell, { ErrorNote, InfoNote, PasswordField, friendlyError, inputCls, labelCls, primaryBtn, secondaryBtn } from './auth/AuthShell';
import { isSharedTestEmail } from '../services/testAccounts';

const Login: React.FC = () => {
  const { signInWithGoogle, signInWithEmail, resetPassword } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [profileName, setProfileName] = useState('');
  const [busy, setBusy] = useState<'email' | 'google' | 'reset' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isTest = isSharedTestEmail(email);

  const run = async (kind: NonNullable<typeof busy>, fn: () => Promise<void>) => {
    setError(null);
    setNotice(null);
    setBusy(kind);
    try {
      await fn();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!email.trim()) return setError('Please enter your email.');
    if (isTest && !profileName.trim()) return setError('Enter the profile name for this testing account.');
    if (!password) return setError('Please enter your password.');
    run('email', () => signInWithEmail(email, password, profileName));
  };

  const handleReset = () => {
    if (!email.trim()) return setError('Enter your email first, then tap "Forgot password".');
    if (isTest) return setError('Testing accounts have no real inbox. Create the profile again with a new password.');
    run('reset', async () => {
      await resetPassword(email);
      setNotice('Reset link sent. Check your inbox, and your spam folder too.');
    });
  };

  const disabled = busy !== null;

  return (
    <AuthShell>
      <h1 className="text-2xl font-bold text-maroon-900">Welcome back</h1>
      <p className="mt-1 text-sm text-maroon-900/60">Hare Krishna! Sign in to continue your sadhana.</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div>
          <label htmlFor="login-email" className={labelCls}>Email</label>
          <input id="login-email" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </div>

        {isTest && (
          <div className="animate-fadeIn">
            <label htmlFor="login-profile" className={labelCls}>Testing profile name</label>
            <input id="login-profile" type="text" placeholder="The name you created it with" value={profileName} onChange={(e) => setProfileName(e.target.value)} className={inputCls} />
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="login-password" className="text-[13px] font-semibold text-maroon-900/80">Password</label>
            <button type="button" onClick={handleReset} disabled={disabled} className="text-[13px] font-medium text-brand-700 transition hover:text-brand-600" style={{ minHeight: 0 }}>
              {busy === 'reset' ? 'Sending…' : 'Forgot password?'}
            </button>
          </div>
          <PasswordField value={password} onChange={setPassword} autoComplete="current-password" placeholder="Your password" />
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}
        {notice && <InfoNote>{notice}</InfoNote>}

        <button type="submit" disabled={disabled} className={primaryBtn}>
          {busy === 'email' && <Loader2 size={18} className="animate-spin" />}
          Sign in
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-[#6B5D58]">
        <span className="h-px flex-1 bg-sandal-200" />
        or
        <span className="h-px flex-1 bg-sandal-200" />
      </div>

      <div className="grid gap-2.5">
        <button type="button" onClick={() => run('google', signInWithGoogle)} disabled={disabled} className={secondaryBtn}>
          {busy === 'google' ? (
            <Loader2 size={18} className="animate-spin text-brand-600" />
          ) : (
            <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="h-[18px] w-[18px]" />
          )}
          Continue with Google
        </button>
      </div>

      <p className="mt-6 text-center text-sm text-maroon-900/70">
        New to Sadhana Sang?{' '}
        <Link to="/signup" className="font-semibold text-brand-700 underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
};

export default Login;
