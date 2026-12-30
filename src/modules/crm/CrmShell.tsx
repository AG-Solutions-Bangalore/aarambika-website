import { useEffect, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarDays,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import type { CrmNavigate, CrmRoute } from './crmNav';
import { crmRouteLabel } from './crmNav';
import type { CrmUser } from './crmApi';
import { initials } from './crmUtils';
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

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ to: CrmRoute; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    label: 'Workspace',
    items: [
      { to: '/crm', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/crm/bookings', label: 'Bookings', icon: CalendarDays },
    ],
  },
  {
    label: 'Venue',
    items: [
      { to: '/crm/halls', label: 'Halls', icon: Building2 },
      { to: '/crm/functions', label: 'Functions', icon: Sparkles },
    ],
  },
  {
    label: 'Insights',
    items: [{ to: '/crm/reports', label: 'Reports', icon: BarChart3 }],
  },
];

type CrmShellProps = {
  route: CrmRoute;
  navigate: CrmNavigate;
  user: CrmUser;
  onLogout: () => Promise<void>;
  onNewBooking: () => void;
  children: ReactNode;
};

export default function CrmShell({ route, navigate, user, onLogout, onNewBooking, children }: CrmShellProps) {
  const [navOpen, setNavOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setNavOpen(false);
  }, [route]);

  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navOpen]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  };

  const todayLabel = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className={styles.shell}>
      {navOpen && (
        <button
          type="button"
          className={styles.navScrim}
          aria-label="Close navigation"
          onClick={() => setNavOpen(false)}
        />
      )}

      <aside className={clsx(styles.sidebar, navOpen && styles.sidebarOpen)} aria-label="CRM navigation">
        <div className={styles.sidebarTop}>
          <button
            type="button"
            className={styles.brandButton}
            onClick={() => navigate('/crm')}
            aria-label="Aarambika CRM dashboard"
          >
            <span className={styles.brandLogo}><ArchMark className={styles.brandLogoMark} /></span>
            <span className={styles.brandWords}>
              <strong>Aarambika</strong>
              <small>Venue CRM</small>
            </span>
          </button>
          <button
            type="button"
            className={styles.sidebarClose}
            onClick={() => setNavOpen(false)}
            aria-label="Close navigation"
          >
            <X size={19} />
          </button>
        </div>

        <nav className={styles.nav} aria-label="Sections">
          {NAV_GROUPS.map(group => (
            <div key={group.label} className={styles.navGroup}>
              <p className={styles.navHeading}>{group.label}</p>
              <ul className={styles.navList}>
                {group.items.map(({ to, label, icon: Icon }) => {
                  const active = route === to;
                  return (
                    <li key={to}>
                      <button
                        type="button"
                        className={clsx(styles.navItem, active && styles.navItemActive)}
                        onClick={() => navigate(to)}
                        aria-current={active ? 'page' : undefined}
                      >
                        <Icon size={18} aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className={styles.sidebarPromo}>
          <span className={styles.sidebarPromoEyebrow}>Public website</span>
          <p>See the venue the way your guests do.</p>
          <a className={styles.sidebarPromoLink} href="/">
            Open website <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>

        <p className={styles.sidebarFoot}>Aarambika · Bengaluru</p>
      </aside>

      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              className={styles.menuButton}
              onClick={() => setNavOpen(true)}
              aria-label="Open navigation"
              aria-expanded={navOpen}
            >
              <Menu size={20} />
            </button>
            <div>
              <p className={styles.topbarCrumb}>Workspace <span>/</span> {crmRouteLabel(route)}</p>
              <p className={styles.topbarDate}>{todayLabel}</p>
            </div>
          </div>

          <div className={styles.topbarRight}>
            <button type="button" className={styles.topbarNew} onClick={onNewBooking}>
              <Plus size={16} aria-hidden="true" />
              <span>New booking</span>
            </button>
            <span className={styles.topbarDivider} aria-hidden="true" />
            <div className={styles.userChip}>
              <span className={styles.avatar} aria-hidden="true">{initials(user.name)}</span>
              <span className={styles.userMeta}>
                <strong>{user.name}</strong>
                <small>{user.role || user.email || 'Venue team'}</small>
              </span>
            </div>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              disabled={loggingOut}
            >
              {loggingOut
                ? <Loader2 size={18} className={styles.spin} aria-hidden="true" />
                : <LogOut size={18} aria-hidden="true" />}
            </button>
          </div>
        </header>

        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}
