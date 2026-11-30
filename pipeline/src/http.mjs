// Polite HTTP client: obeys robots.txt, identifies itself, rate-limits per host.
import robotsParser from 'robots-parser';

export const USER_AGENT =
  'RunEventsPKBot/1.0 (personal non-commercial running-event finder; respects robots.txt)';

const MIN_DELAY_MS = 2000; // between requests to the same host
const TIMEOUT_MS = 25000;

const robotsCache = new Map(); // origin -> robots parser
const lastHit = new Map(); // host -> timestamp
const stats = { requests: 0, blocked: 0, failed: 0 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getRobots(origin) {
  if (robotsCache.has(origin)) return robotsCache.get(origin);
  let txt = '';
  try {
    const r = await fetch(`${origin}/robots.txt`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (r.ok) txt = await r.text();
  } catch {
    /* no robots.txt reachable -> treat as allowed */
  }
  const parser = robotsParser(`${origin}/robots.txt`, txt);
  robotsCache.set(origin, parser);
  return parser;
}

async function throttle(url) {
  const { host } = new URL(url);
  const robots = await getRobots(new URL(url).origin);
  const crawlDelay = (robots.getCrawlDelay(USER_AGENT) || 0) * 1000;
  const wait = Math.max(MIN_DELAY_MS, crawlDelay) - (Date.now() - (lastHit.get(host) || 0));
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
}

export class BlockedError extends Error {}

/** Fetch a URL as text. Throws BlockedError if robots.txt disallows it. */
export async function fetchText(url, { accept = 'text/html,application/xhtml+xml,*/*', timeoutMs = url.endsWith('.xml') ? 90000 : TIMEOUT_MS } = {}) {
  const robots = await getRobots(new URL(url).origin);
  if (robots.isAllowed(url, USER_AGENT) === false) {
    stats.blocked++;
    throw new BlockedError(`robots.txt disallows ${url}`);
  }
  for (let attempt = 1; attempt <= 2; attempt++) {
    await throttle(url);
    stats.requests++;
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: accept, 'Accept-Language': 'en' },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      if (r.status === 403 || r.status === 401) throw new BlockedError(`HTTP ${r.status} for ${url}`);
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      return await r.text();
    } catch (e) {
      if (e instanceof BlockedError || attempt === 2) {
        stats.failed++;
        throw e;
      }
    }
  }
}

export async function fetchJson(url) {
  return JSON.parse(await fetchText(url, { accept: 'application/json' }));
}

export function httpStats() {
  return { ...stats };
}
