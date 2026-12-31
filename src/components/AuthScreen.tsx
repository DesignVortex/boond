import React, { useState } from 'react';
import { supabase } from '../utils/supabaseClient';
import { ThemeMode } from '../utils/storage';
import { BoondLogo } from './BoondLogo';

interface Props {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSignedIn: () => Promise<void>;
}

type AuthMode = 'signin' | 'signup';

// 10x10 rupee glyph tiles matching the Savings Box prototype
const RUPEE_TILES = new Set([
  13, 14, 15, 16, 17, 18,
  26,
  33, 34, 35, 36, 37, 38,
  47,
  53, 54, 55, 56, 57,
  64,
  75,
  86, 87, 88,
]);
const GOLD_TILE = 88;

function mapAuthError(err: unknown, mode: AuthMode): string {
  const msg =
    typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: string }).message ?? '')
      : typeof err === 'string'
        ? err
        : '';

  const lower = msg.toLowerCase();
  if (
    lower.includes('invalid') &&
    (lower.includes('password') || lower.includes('credential') || lower.includes('email'))
  ) {
    return 'Invalid email or password. Please check your details and try again.';
  }
  if (lower.includes('already') || lower.includes('exists') || lower.includes('duplicate')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('password') && (lower.includes('short') || lower.includes('least') || lower.includes('8'))) {
    return 'Password must be at least 8 characters long.';
  }
  if (
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('load failed')
  ) {
    return 'Unable to reach Neon Auth right now. Check your internet connection and try again.';
  }
  if (lower.includes('404')) {
    return 'Auth service endpoint returned 404. Please refresh the app or check your deployment URL.';
  }
  return (
    msg ||
    (mode === 'signup'
      ? 'Could not create account. Please try again.'
      : 'Could not sign in. Please try again.')
  );
}

export const AuthScreen: React.FC<Props> = ({
  theme,
  onToggleTheme,
  onSignedIn,
}) => {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Enter your name so we can personalize your savings box.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: { name: name.trim() },
          },
        });
        if (signUpError) {
          setError(mapAuthError(signUpError, 'signup'));
          return;
        }
        if (!data.session) {
          setError('Account created! Please check your email to confirm your account, then sign in.');
          return;
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) {
          setError(mapAuthError(signInError, 'signin'));
          return;
        }
      }
      await onSignedIn();
    } catch (err) {
      setError(mapAuthError(err, mode));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (oauthError) {
        setError(mapAuthError(oauthError, 'signin'));
        setBusy(false);
      }
    } catch (err) {
      setError(mapAuthError(err, 'signin'));
      setBusy(false);
    }
  };

  return (
    <div className="phone-frame">
      <div className={`auth-banner${mode === 'signup' ? ' is-compact' : ''}`}>
        <div className="auth-banner-top">
          <span className="auth-slot" aria-hidden="true" />
          <button
            type="button"
            className="banner-theme-btn"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
        </div>

        <div className="banner-mini-grid" aria-hidden="true">
          {Array.from({ length: 100 }, (_, i) => {
            const num = i + 1;
            const isGold = num === GOLD_TILE;
            const isRupee = !isGold && RUPEE_TILES.has(num);
            return (
              <span
                key={num}
                className={`banner-tile tabular${isGold ? ' is-gold' : isRupee ? ' is-rupee' : ''}`}
              >
                {num}
              </span>
            );
          })}
        </div>
      </div>

      <main className="auth-body">
        <div>
          <div style={{ marginBottom: 14 }}>
            <BoondLogo theme={theme} height={36} />
          </div>
          <h1 className="auth-heading">
            {mode === 'signup' ? 'Start your savings box' : 'Open your savings box'}
          </h1>

          <form className="auth-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
            {mode === 'signup' ? (
              <div className="field-group">
                <label className="field-label" htmlFor="auth-name">
                  Your name
                </label>
                <div className="text-input-box">
                  <input
                    id="auth-name"
                    className="text-input"
                    type="text"
                    autoComplete="name"
                    placeholder="e.g. Aarav"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    disabled={busy}
                  />
                </div>
              </div>
            ) : null}

            <div className="field-group">
              <label className="field-label" htmlFor="auth-email">
                Email address
              </label>
              <div className="text-input-box">
                <input
                  id="auth-email"
                  className="text-input"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  disabled={busy}
                />
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="auth-password">
                Password
              </label>
              <div className="text-input-box">
                <input
                  id="auth-password"
                  className="text-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder={mode === 'signup' ? 'Minimum 8 characters' : 'Your password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  disabled={busy}
                />
                <button
                  type="button"
                  className="show-pw-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            {error ? (
              <p className="error-text" role="alert">
                {error}
              </p>
            ) : null}

            <div className="auth-actions">
              <button type="submit" className="btn-cta-pink" disabled={busy}>
                {busy
                  ? mode === 'signup'
                    ? 'Creating account…'
                    : 'Signing in…'
                  : mode === 'signup'
                    ? 'Create account'
                    : 'Sign in'}
              </button>

              <button
                type="button"
                className="btn-outline-ink"
                onClick={() => void handleGoogleSignIn()}
                disabled={busy}
              >
                Continue with Google
              </button>
            </div>
          </form>
        </div>

        <div>
          <p className="auth-footer">
            {mode === 'signup' ? 'Already have a box? ' : 'New here? '}
            <button
              type="button"
              className="inline-link-btn"
              onClick={() => {
                setMode(mode === 'signin' ? 'signup' : 'signin');
                setError(null);
              }}
            >
              {mode === 'signup' ? 'Sign in' : 'Create account'}
            </button>
          </p>
          <p className="disclaimer-note">
            Tracks savings progress only — does not hold or transfer money.
          </p>
        </div>
      </main>
    </div>
  );
};
