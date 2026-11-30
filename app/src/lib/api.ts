// Loads the live events feed. Order: your events server -> hosted feed -> last cached copy -> bundled copy.
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { Feed } from './types';

const CACHE_KEY = 'feed:v1';
const SERVER_KEY = 'settings:serverUrl';

// Optional hosted feed (for example the GitHub Pages URL the scheduled scraper publishes to).
const HOSTED_FEED = process.env.EXPO_PUBLIC_FEED_URL || (Constants.expoConfig?.extra?.feedUrl as string | undefined) || '';

/** While running from `expo start`, the PC's LAN IP is known from the dev server address. */
function devServerGuess(): string | null {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.protocol}//${window.location.hostname}:4000`;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:4000` : null;
}

export async function getServerUrl(): Promise<string | null> {
  const saved = await AsyncStorage.getItem(SERVER_KEY).catch(() => null);
  return saved || process.env.EXPO_PUBLIC_API_URL || devServerGuess();
}

export async function setServerUrl(url: string | null) {
  if (url) await AsyncStorage.setItem(SERVER_KEY, url.replace(/\/+$/, ''));
  else await AsyncStorage.removeItem(SERVER_KEY);
}

async function fetchJson(url: string, init?: RequestInit, timeoutMs = 12000): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { ...init, signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

export type FeedOrigin = 'server' | 'hosted' | 'cache' | 'bundled';

export async function loadCached(): Promise<Feed | null> {
  try {
    const s = await AsyncStorage.getItem(CACHE_KEY);
    return s ? (JSON.parse(s) as Feed) : null;
  } catch {
    return null;
  }
}

export function loadBundled(): Feed {
  // Snapshot of the most recent scrape, written by the pipeline into assets/events.json.
  return require('../../assets/events.json') as Feed;
}

const newer = (a: Feed | null, b: Feed | null) =>
  !a ? b : !b ? a : new Date(a.generatedAt) >= new Date(b.generatedAt) ? a : b;

/** Fetch the freshest feed available. Never throws: falls back to cache, then the bundled copy. */
export async function fetchFeed(): Promise<{ feed: Feed; origin: FeedOrigin; error?: string }> {
  const errors: string[] = [];
  const server = await getServerUrl();
  if (server) {
    try {
      const feed: Feed = await fetchJson(`${server}/api/events`, undefined, 15000);
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(feed)).catch(() => {});
      return { feed, origin: 'server' };
    } catch (e: any) {
      errors.push(`server: ${e?.message ?? e}`);
    }
  }
  if (HOSTED_FEED) {
    try {
      const feed: Feed = await fetchJson(`${HOSTED_FEED}${HOSTED_FEED.includes('?') ? '&' : '?'}t=${Date.now()}`);
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(feed)).catch(() => {});
      return { feed, origin: 'hosted' };
    } catch (e: any) {
      errors.push(`hosted: ${e?.message ?? e}`);
    }
  }
  const cached = await loadCached();
  const bundled = loadBundled();
  const best = newer(cached, bundled)!;
  return { feed: best, origin: best === cached ? 'cache' : 'bundled', error: errors.join(' · ') || 'No live source configured' };
}

/** Ask the server to scrape every source right now (takes a few minutes). */
export async function triggerScrape(): Promise<Feed> {
  const server = await getServerUrl();
  if (!server) throw new Error('No events server set');
  const feed: Feed = await fetchJson(`${server}/api/refresh`, { method: 'POST' }, 10 * 60 * 1000);
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(feed)).catch(() => {});
  return feed;
}

export const hostedFeedUrl = HOSTED_FEED;
