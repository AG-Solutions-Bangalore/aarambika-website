import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  getActiveFunctions,
  getActiveHalls,
  getPublicCompany,
  getSitemap,
  type Company,
  type FunctionItem,
  type Hall,
  type SitemapEntry,
} from '../lib/api';

export type SiteSnapshot = {
  halls: Hall[];
  functions: FunctionItem[];
  company: Company | null;
  sitemap: SitemapEntry[];
  failures: string[];
};

type SiteDataValue = SiteSnapshot & {
  loading: boolean;
  reload: () => void;
};

const EMPTY: SiteSnapshot = { halls: [], functions: [], company: null, sitemap: [], failures: [] };

let cached: SiteSnapshot | null = null;
let inFlight: Promise<SiteSnapshot> | null = null;

async function loadSnapshot(force = false): Promise<SiteSnapshot> {
  if (cached && !force) return cached;
  if (inFlight && !force) return inFlight;
  inFlight = (async () => {
    const [halls, functions, company, sitemap] = await Promise.allSettled([
      getActiveHalls(),
      getActiveFunctions(),
      getPublicCompany(),
      getSitemap(),
    ]);
    const failures: string[] = [];
    if (halls.status === 'rejected') failures.push('halls');
    if (functions.status === 'rejected') failures.push('functions');
    if (company.status === 'rejected') failures.push('company');
    if (sitemap.status === 'rejected') failures.push('sitemap');
    const snapshot: SiteSnapshot = {
      halls: halls.status === 'fulfilled' ? halls.value : [],
      functions: functions.status === 'fulfilled' ? functions.value : [],
      company: company.status === 'fulfilled' ? company.value : null,
      sitemap: sitemap.status === 'fulfilled' ? sitemap.value.data : [],
      failures,
    };
    cached = snapshot;
    return snapshot;
  })();
  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

const SiteDataContext = createContext<SiteDataValue>({ ...EMPTY, loading: true, reload: () => {} });

export function SiteDataProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<SiteSnapshot | null>(cached);
  const [loading, setLoading] = useState(!cached);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    setLoading(true);
    loadSnapshot(tick > 0)
      .then(next => { if (live) setSnapshot(next); })
      .catch(() => { if (live) setSnapshot(prev => prev ?? EMPTY); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [tick]);

  const reload = useCallback(() => setTick(value => value + 1), []);
  const value = useMemo<SiteDataValue>(() => ({
    ...(snapshot ?? EMPTY),
    loading,
    reload,
  }), [snapshot, loading, reload]);

  return <SiteDataContext.Provider value={value}>{children}</SiteDataContext.Provider>;
}

export function useSiteData(): SiteDataValue {
  return useContext(SiteDataContext);
}
