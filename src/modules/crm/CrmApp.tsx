import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  clearSession,
  getStoredUser,
  getToken,
  logoutCrm,
  setUnauthorizedHandler,
  type CrmUser,
} from './crmApi';
import {
  cleanPathname,
  crmRouteLabel,
  resolveCrmRoute,
  type CrmNavigate,
  type CrmRoute,
} from './crmNav';
import { ToastProvider, useToast } from './crmUi';
import CrmLogin from './CrmLogin';
import CrmShell from './CrmShell';
import CrmDashboard from './CrmDashboard';
import CrmCatalog from './CrmCatalog';
import CrmBookings from './CrmBookings';
import CrmReports from './CrmReports';

function CrmWorkspace() {
  const { notify } = useToast();
  const [token, setToken] = useState(() => getToken());
  const [user, setUser] = useState<CrmUser | null>(() => getStoredUser());
  const [route, setRoute] = useState<CrmRoute>(() => resolveCrmRoute(window.location.pathname));
  const [newBookingRequest, setNewBookingRequest] = useState(0);

  /* CRM scrollbars + route-scoped chrome. */
  useEffect(() => {
    document.documentElement.classList.add('crm-root');
    return () => document.documentElement.classList.remove('crm-root');
  }, []);

  /* Keep the History API router in sync with browser navigation. */
  useEffect(() => {
    const onPopState = () => {
      const clean = cleanPathname(window.location.pathname);
      const resolved = resolveCrmRoute(window.location.pathname);
      if (clean !== resolved) window.history.replaceState(null, '', resolved);
      setRoute(resolved);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  /* Normalise unknown or unauthenticated URLs to a known CRM route. */
  useEffect(() => {
    const clean = cleanPathname(window.location.pathname);
    const resolved = resolveCrmRoute(window.location.pathname);
    if (clean !== resolved) window.history.replaceState(null, '', resolved);
    setRoute(resolved);
  }, [token]);

  useEffect(() => {
    document.title = !token
      ? 'Sign in · Aarambika CRM'
      : crmRouteLabel(route) + ' · Aarambika CRM';
  }, [route, token]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      /* Several parallel calls can fail with 401 together; handle the expiry once. */
      if (!getToken()) return;
      clearSession();
      setToken('');
      setUser(null);
      notify('Your session has expired. Please sign in again.', 'error');
    });
    return () => setUnauthorizedHandler(null);
  }, [notify]);

  const navigate = useCallback<CrmNavigate>((to, options) => {
    const current = cleanPathname(window.location.pathname);
    if (options?.replace) window.history.replaceState(null, '', to);
    else if (current !== to) window.history.pushState(null, '', to);
    setRoute(to);
  }, []);

  const handleLoggedIn = useCallback((result: { token: string; user: CrmUser }) => {
    setToken(result.token);
    setUser(result.user);
    const clean = cleanPathname(window.location.pathname);
    const resolved = resolveCrmRoute(window.location.pathname);
    if (clean !== resolved) window.history.replaceState(null, '', resolved);
    setRoute(resolved);
    notify('Welcome back, ' + result.user.name + '.', 'success');
  }, [notify]);

  const handleLogout = useCallback(async () => {
    await logoutCrm();
    setToken('');
    setUser(null);
    setNewBookingRequest(0);
    notify('You have been signed out.', 'info');
  }, [notify]);

  const openNewBooking = useCallback(() => {
    navigate('/crm/bookings');
    setNewBookingRequest(count => count + 1);
  }, [navigate]);

  const handleAutoNewHandled = useCallback(() => {
    setNewBookingRequest(0);
  }, []);

  if (!token) return <CrmLogin onLoggedIn={handleLoggedIn} />;

  let content: ReactNode;
  switch (route) {
    case '/crm/halls':
      content = <CrmCatalog key="halls" kind="hall" />;
      break;
    case '/crm/functions':
      content = <CrmCatalog key="functions" kind="function" />;
      break;
    case '/crm/bookings':
      content = (
        <CrmBookings
          autoNewRequest={newBookingRequest}
          onAutoNewHandled={handleAutoNewHandled}
        />
      );
      break;
    case '/crm/reports':
      content = <CrmReports />;
      break;
    case '/crm':
    default:
      content = <CrmDashboard navigate={navigate} onNewBooking={openNewBooking} />;
      break;
  }

  return (
    <CrmShell
      route={route}
      navigate={navigate}
      user={user ?? { name: 'Administrator' }}
      onLogout={handleLogout}
      onNewBooking={openNewBooking}
    >
      {content}
    </CrmShell>
  );
}

export default function CrmApp() {
  return (
    <ToastProvider>
      <CrmWorkspace />
    </ToastProvider>
  );
}
