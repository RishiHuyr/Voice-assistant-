import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  AudioLines,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { apiLogin, apiSignup, type OrvyaUser } from '../firebase';

type AuthPagesProps = {
  mode: 'login' | 'signup';
  redirectNotice?: string;
  onSwitchMode: (mode: 'login' | 'signup') => void;
  onBackHome: () => void;
  onSuccess: (user: OrvyaUser) => void;
};

export function AuthPages({
  mode,
  redirectNotice,
  onSwitchMode,
  onBackHome,
  onSuccess,
}: AuthPagesProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup') {
      if (name.trim().length < 2) {
        setError('Full name must be at least 2 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    const res =
      mode === 'login'
        ? await apiLogin(cleanEmail, password)
        : await apiSignup({
            name: name.trim(),
            email: cleanEmail,
            password,
            confirmPassword,
          });
    setSubmitting(false);

    if (res.error || !res.user) {
      setError(res.error || 'Authentication failed.');
      return;
    }
    onSuccess(res.user);
  };

  return (
    <div className="authpage">
      <div className="authbg" aria-hidden="true">
        <i className="ab1" />
        <i className="ab2" />
      </div>

      <div className="authshell">
        <div className="authtop">
          <button type="button" className="authback" onClick={onBackHome}>
            <ArrowLeft size={16} /> Back to home
          </button>
          <div className="authbrand">
            <span className="brandmark">
              <AudioLines size={19} />
            </span>
            <b>orvya</b>
          </div>
        </div>

        <div className="authcard">
          <div className="authheader">
            <span className="autheyebrow">
              <ShieldCheck size={14} /> SECURE VOICE WORKSPACE
            </span>
            <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
            <p>
              {mode === 'login'
                ? 'Sign in to access your guided forms, voice assistant, and saved applications.'
                : 'Register to save your forms securely and access multilingual voice assistance.'}
            </p>
          </div>

          {redirectNotice && !error && (
            <div className="authnotice" role="status">
              <AlertCircle size={15} />
              <span>{redirectNotice}</span>
            </div>
          )}

          {error && (
            <div className="autherror" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          <form className="authform" onSubmit={handleSubmit} noValidate>
            {mode === 'signup' && (
              <label className="authfield">
                <span>Full Name</span>
                <div className="authinput">
                  <User size={16} />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Kanika Verma"
                    autoComplete="name"
                    required
                  />
                </div>
              </label>
            )}

            <label className="authfield">
              <span>Email</span>
              <div className="authinput">
                <Mail size={16} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                  required
                />
              </div>
            </label>

            <label className="authfield">
              <span>Password</span>
              <div className="authinput">
                <Lock size={16} />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                />
                <button
                  type="button"
                  className="authpeek"
                  onClick={() => setShowPass((s) => !s)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>

            {mode === 'signup' && (
              <label className="authfield">
                <span>Confirm Password</span>
                <div className="authinput">
                  <Lock size={16} />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    required
                  />
                </div>
              </label>
            )}

            <button type="submit" className="primary authsubmit" disabled={submitting}>
              {submitting
                ? mode === 'login'
                  ? 'Signing in…'
                  : 'Creating account…'
                : mode === 'login'
                  ? 'Sign in'
                  : 'Create account'}
              <ChevronRight size={17} />
            </button>
          </form>

          <div className="authswitch">
            {mode === 'login' ? (
              <>
                Don’t have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    onSwitchMode('signup');
                  }}
                >
                  Sign up
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    onSwitchMode('login');
                  }}
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
