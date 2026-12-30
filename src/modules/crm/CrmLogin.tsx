import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Building2,
  CalendarDays,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  User,
} from 'lucide-react';
import clsx from 'clsx';
import { loginCrm, type CrmUser } from './crmApi';
import { errorMessage } from './crmUtils';
import styles from './Crm.module.css';

function ArchMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 30 34" fill="none" aria-hidden="true" className={className}>
      <path d="M5 31V15C5 9.477 9.477 5 15 5C20.523 5 25 9.477 25 15V31" stroke="currentColor" strokeWidth="1.4" />
      <path d="M9.5 31V16.5C9.5 13.462 11.962 11 15 11C18.038 11 20.5 13.462 20.5 16.5V31" stroke="#C9A96E" strokeWidth="1.2" />
      <path d="M15 2V5M15 17C13.6 20 13.6 23.2 15 26C16.4 23.2 16.4 20 15 17Z" stroke="#C9A96E" strokeWidth="1.2" />
      <line x1="2" y1="31" x2="28" y2="31" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

const HIGHLIGHTS = [
  { icon: CalendarDays, title: 'Bookings at a glance', text: 'Track enquiries, confirmations and event days in one calm view.' },
  { icon: Building2, title: 'Halls & functions', text: 'Keep your spaces, offerings and photo galleries up to date.' },
  { icon: BarChart3, title: 'Reports that help', text: 'Export booking summaries for any date range in a click.' },
];

export default function CrmLogin({ onLoggedIn }: { onLoggedIn: (result: { token: string; user: CrmUser }) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (!username.trim() || !password.trim()) {
      setError('Enter your username and password to continue.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const result = await loginCrm(username, password);
      onLoggedIn(result);
    } catch (err) {
      setError(errorMessage(err, 'We could not sign you in. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.loginPage}>
      <section className={styles.loginVisual} aria-label="About the Aarambika CRM">
        <div className={styles.loginVisualGlow} aria-hidden="true" />
        <div className={styles.loginVisualInner}>
          <a className={styles.loginBrand} href="/" aria-label="Aarambika website">
            <span className={styles.loginLogo}><ArchMark className={styles.loginLogoMark} /></span>
            <span>
              <span className={styles.loginBrandName}>Aarambika</span>
              <span className={styles.loginBrandSub}>Venue CRM</span>
            </span>
          </a>

          <div className={styles.loginVisualCopy}>
            <p className={styles.loginKicker}>Venue operations</p>
            <h1 className={styles.loginHeadline}>
              Every celebration,<br /><em>beautifully managed.</em>
            </h1>
            <p className={styles.loginLead}>
              One quiet workspace for your halls, functions, bookings and reports — built for the team behind the venue.
            </p>
          </div>

          <ul className={styles.loginHighlights}>
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className={styles.loginHighlight}>
                <span className={styles.loginHighlightIcon}><Icon size={17} /></span>
                <span>
                  <strong>{title}</strong>
                  <small>{text}</small>
                </span>
              </li>
            ))}
          </ul>

          <div className={styles.loginVisualFoot}>
            <span>Bengaluru, Karnataka</span>
            <a href="/">Back to website <ArrowRight size={13} /></a>
          </div>
        </div>
      </section>

      <main className={styles.loginPanel}>
        <div className={styles.loginCard}>
          <p className={styles.loginEyebrow}>CRM workspace</p>
          <h2 className={styles.loginTitle}>Welcome back</h2>
          <p className={styles.loginSubtitle}>Sign in with your panel credentials to manage Aarambika.</p>

          {error && (
            <div className={styles.loginError} role="alert">
              <AlertCircle size={17} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form className={styles.loginForm} onSubmit={handleSubmit} noValidate>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Username</span>
              <span className={styles.inputWrap}>
                <User size={17} className={styles.inputIcon} aria-hidden="true" />
                <input
                  className={styles.input}
                  type="text"
                  name="username"
                  value={username}
                  onChange={event => setUsername(event.target.value)}
                  placeholder="Enter your username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={busy}
                  autoFocus
                />
              </span>
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Password</span>
              <span className={clsx(styles.inputWrap, styles.inputWrapPassword)}>
                <Lock size={17} className={styles.inputIcon} aria-hidden="true" />
                <input
                  className={styles.input}
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  disabled={busy}
                />
                <button
                  type="button"
                  className={styles.loginPasswordToggle}
                  onClick={() => setShowPassword(value => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>

            <button type="submit" className={styles.loginSubmit} disabled={busy}>
              {busy ? <Loader2 size={18} className={styles.spin} aria-hidden="true" /> : null}
              <span>{busy ? 'Signing in…' : 'Sign in to workspace'}</span>
              {!busy && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </form>

          <p className={styles.loginHelp}>
            Forgot your credentials? Contact the venue administrator to reset access.
          </p>
        </div>

        <p className={styles.loginFooter}>
          <span>© {new Date().getFullYear()} Aarambika</span>
          <span className={styles.loginFooterDot} aria-hidden="true">•</span>
          <a href="/">View public website</a>
        </p>
      </main>
    </div>
  );
}
