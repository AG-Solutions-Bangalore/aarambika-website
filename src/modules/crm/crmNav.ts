export const CRM_ROUTES = ['/crm', '/crm/halls', '/crm/functions', '/crm/bookings', '/crm/reports'] as const;

export type CrmRoute = (typeof CRM_ROUTES)[number];
export type CrmNavigate = (to: CrmRoute, options?: { replace?: boolean }) => void;

export function cleanPathname(pathname = window.location.pathname): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed || '/';
}

const ROUTE_LABELS: Record<CrmRoute, string> = {
  '/crm': 'Dashboard',
  '/crm/halls': 'Halls',
  '/crm/functions': 'Functions',
  '/crm/bookings': 'Bookings',
  '/crm/reports': 'Reports',
};

export function crmRouteLabel(route: CrmRoute): string {
  return ROUTE_LABELS[route];
}

export function resolveCrmRoute(pathname: string): CrmRoute {
  const clean = cleanPathname(pathname);
  return (CRM_ROUTES as readonly string[]).includes(clean) ? clean as CrmRoute : '/crm';
}
