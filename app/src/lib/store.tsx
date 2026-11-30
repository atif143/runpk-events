// App state: the live feed, favourites, reminders and filters (persisted where it matters).
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchFeed, loadBundled, loadCached, triggerScrape, type FeedOrigin } from './api';
import { scheduleReminders, cancelReminders } from './notifications';
import type { Feed, Filters, RunEvent } from './types';
import { EMPTY_FILTERS } from './types';

const FAV_KEY = 'favourites:v1';
const REM_KEY = 'reminders:v1';

type Reminders = Record<string, { ids: string[]; times: string[] }>;

interface Store {
  feed: Feed;
  origin: FeedOrigin;
  loadError: string | null;
  loading: boolean;
  refresh: () => Promise<void>;
  scrapeNow: () => Promise<void>;
  scraping: boolean;
  favourites: string[];
  toggleFavourite: (id: string) => void;
  reminders: Reminders;
  toggleReminder: (e: RunEvent) => Promise<boolean>;
  filters: Filters;
  setFilters: (f: Filters | ((f: Filters) => Filters)) => void;
  byId: (id: string) => RunEvent | undefined;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [feed, setFeed] = useState<Feed>(() => loadBundled());
  const [origin, setOrigin] = useState<FeedOrigin>('bundled');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [scraping, setScraping] = useState(false);
  const [favourites, setFavourites] = useState<string[]>([]);
  const [reminders, setReminders] = useState<Reminders>({});
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);

  const refresh = useCallback(async () => {
    setLoading(true);
    const r = await fetchFeed();
    setFeed(r.feed);
    setOrigin(r.origin);
    setLoadError(r.error ?? null);
    setLoading(false);
  }, []);

  const scrapeNow = useCallback(async () => {
    setScraping(true);
    try {
      const f = await triggerScrape();
      setFeed(f);
      setOrigin('server');
      setLoadError(null);
    } finally {
      setScraping(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const cached = await loadCached();
      if (cached && new Date(cached.generatedAt) > new Date(feed.generatedAt)) {
        setFeed(cached);
        setOrigin('cache');
      }
      try {
        setFavourites(JSON.parse((await AsyncStorage.getItem(FAV_KEY)) || '[]'));
        setReminders(JSON.parse((await AsyncStorage.getItem(REM_KEY)) || '{}'));
      } catch {}
      await refresh();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleFavourite = useCallback((id: string) => {
    setFavourites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      AsyncStorage.setItem(FAV_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const toggleReminder = useCallback(
    async (e: RunEvent) => {
      const existing = reminders[e.id];
      const next = { ...reminders };
      if (existing) {
        await cancelReminders(existing.ids);
        delete next[e.id];
      } else {
        next[e.id] = await scheduleReminders(e);
      }
      setReminders(next);
      await AsyncStorage.setItem(REM_KEY, JSON.stringify(next)).catch(() => {});
      return !existing;
    },
    [reminders],
  );

  const index = useMemo(() => new Map(feed.events.map((e) => [e.id, e])), [feed]);

  const value: Store = {
    feed,
    origin,
    loadError,
    loading,
    refresh,
    scrapeNow,
    scraping,
    favourites,
    toggleFavourite,
    reminders,
    toggleReminder,
    filters,
    setFilters,
    byId: (id) => index.get(id),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

// ---------- filtering ----------
const DIST_MATCH: Record<string, (km: number) => boolean> = {
  '5K': (k) => k >= 4 && k <= 6,
  '10K': (k) => k >= 8 && k <= 12,
  Half: (k) => k > 20 && k < 22,
  Marathon: (k) => k > 41 && k < 43,
  Ultra: (k) => k > 43,
};

export type Scope = 'pakistan' | 'virtual' | 'free' | 'saved';

export function applyFilters(events: RunEvent[], f: Filters, scope: Scope, favourites: string[]) {
  const q = f.query.trim().toLowerCase();
  const now = Date.now();
  const horizon = f.dateRange === 'month' ? 31 : f.dateRange === '3months' ? 92 : f.dateRange === 'year' ? 366 : null;
  const startOfToday = new Date(new Date().toDateString()).getTime();
  return events.filter((e) => {
    // The feed may be a few hours old: hide anything that has already finished.
    const end = e.endDate || e.startDate;
    if (end && new Date(end).getTime() < startOfToday) return false;
    if (scope === 'pakistan' && e.mode !== 'in-person') return false;
    if (scope === 'virtual' && e.mode !== 'virtual') return false;
    // Free Runs: no entry fee AND you get something (medal, T-shirt, gifts...).
    if (scope === 'free' && !(e.isFree && (e.medal || e.perks.some((p) => ['medal', 't-shirt', 'gifts', 'certificate'].includes(p)))))
      return false;
    if (scope === 'saved' && !favourites.includes(e.id)) return false;
    if ((scope === 'free' || scope === 'saved') && f.mode !== 'all' && e.mode !== f.mode) return false;
    if (f.city && scope !== 'virtual' && e.city !== f.city) return false;
    if (f.medalOnly && !e.medal) return false;
    if (f.shipsToPkOnly && e.mode === 'virtual' && e.shipsToPakistan !== 'yes' && e.shipsToPakistan !== 'likely') return false;
    if (f.distances.length && !f.distances.some((d) => e.distancesKm.some(DIST_MATCH[d]))) return false;
    if (horizon && e.startDate) {
      const t = new Date(e.startDate).getTime();
      if (t > now + horizon * 86400000) return false;
    }
    if (q) {
      const hay = `${e.name} ${e.city} ${e.organizer ?? ''} ${e.distances.join(' ')} ${e.venue ?? ''}`.toLowerCase();
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

/** In-person: soonest race first. Virtual: closing soonest first, open-ended challenges last. */
export function sortEvents(list: ReturnType<typeof applyFilters>) {
  const key = (e: (typeof list)[number]) => (e.mode === 'virtual' ? e.endDate : e.startDate) || '9999';
  return [...list].sort((a, b) => key(a).localeCompare(key(b)) || a.name.localeCompare(b.name));
}

export const activeFilterCount = (f: Filters) =>
  (f.city ? 1 : 0) + f.distances.length + (f.dateRange !== 'all' ? 1 : 0) + (f.mode !== 'all' ? 1 : 0) + (f.medalOnly ? 1 : 0) + (f.shipsToPkOnly ? 1 : 0);
