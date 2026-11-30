// Runs every source, normalises + de-duplicates, keeps upcoming events, writes events.json.
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pakistanSources } from './sources/pakistan.mjs';
import { virtualSources } from './sources/virtual.mjs';
import { distanceLabel } from './extract.mjs';
import { httpStats } from './http.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const OUTPUT = resolve(ROOT, 'data', 'events.json');
const APP_FALLBACK = resolve(ROOT, '..', 'app', 'assets', 'events.json');

const SPONSOR_WORDS = /\b(byd|milo|abbott|presented by|powered by|the|official)\b/gi;
const key = (e) =>
  `${e.mode}|${(e.name || '')
    .toLowerCase()
    .replace(/20\d\d/g, '')
    .replace(/\d+(st|nd|rd|th)\b/g, '')
    .replace(SPONSOR_WORDS, '')
    .replace(/[^a-z]/g, '')}|${e.startDate ? e.startDate.slice(0, 7) : ''}`;

const isOfficial = (e) => e.sources.some((s) => /official/i.test(s.name));

/** Merge two raw records of the same event; organiser data wins, aggregators fill gaps. */
function merge(a, b) {
  const [p, s] = isOfficial(b) && !isOfficial(a) ? [b, a] : [a, b];
  const out = { ...s, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v !== null && v !== undefined && !(Array.isArray(v) && !v.length))) };
  out.distancesKm = [...new Set([...(a.distancesKm || []), ...(b.distancesKm || [])])].sort((x, y) => x - y);
  out.perks = [...new Set([...(a.perks || []), ...(b.perks || [])])];
  out.sources = [...a.sources, ...b.sources].filter((v, i, arr) => arr.findIndex((x) => x.url === v.url) === i);
  out.fee = p.fee || s.fee;
  out.startDate = p.startDate || s.startDate;
  // Prefer the organiser's registration link over an aggregator page.
  out.registrationUrl = [p.registrationUrl, s.registrationUrl, p.website, s.website].find((u) => u && !/sundaymarathon|endorphins|finishers|allevents/.test(u)) || p.registrationUrl || s.registrationUrl;
  if (!out.name || (s.name && s.name.length > out.name.length && /20\d\d/.test(s.name) && !/20\d\d/.test(out.name))) out.name = s.name;
  return out;
}

function finalise(e, now) {
  const medal = e.perks.includes('medal') ? true : null;
  const free = e.fee?.free === true;
  const id = createHash('sha1').update(key(e)).digest('hex').slice(0, 12);
  return {
    id,
    name: e.name,
    mode: e.mode,
    city: e.mode === 'virtual' ? 'Virtual' : e.city || 'Pakistan',
    country: e.country || null,
    venue: e.venue || null,
    startDate: e.startDate || null,
    endDate: e.endDate || null,
    distancesKm: e.distancesKm,
    distances: [...new Set(e.distancesKm.map((k) => distanceLabel(k, e.mode)))],
    fee: e.fee || null,
    isFree: free,
    deadline: e.deadline || null,
    registrationUrl: e.registrationUrl,
    website: e.website || null,
    medal, // true = page says medal; null = not stated
    perks: e.perks,
    // Virtual only: can the medal be posted to Pakistan? yes | likely | no | unknown
    shipsToPakistan: e.mode === 'virtual' ? e.shipping?.status || 'unknown' : null,
    shippingNote: e.mode === 'virtual' ? e.shipping?.note || null : null,
    image: e.image || null,
    organizer: e.organizer || null,
    description: e.description || null,
    status: e.status || 'scheduled',
    sources: e.sources,
    lastChecked: now.toISOString(),
  };
}

export async function scrape({ log = console.log, only } = {}) {
  const now = new Date();
  const ctx = { log, now, currentYear: now.getUTCFullYear() };
  const sources = [...pakistanSources, ...virtualSources].filter((s) => !only || only.includes(s.id));
  const raw = [];
  const report = [];
  for (const src of sources) {
    const t0 = Date.now();
    log(`> ${src.name}`);
    try {
      const evs = await src.run(ctx);
      raw.push(...evs);
      report.push({ source: src.name, ok: true, events: evs.length, ms: Date.now() - t0 });
      log(`  = ${evs.length} events`);
    } catch (e) {
      report.push({ source: src.name, ok: false, error: e.message, ms: Date.now() - t0 });
      log(`  ! failed: ${e.message}`);
    }
  }

  // Keep events that are upcoming (or virtual ones still open / undated).
  const today = new Date(now.toISOString().slice(0, 10));
  const upcoming = raw.filter((e) => {
    if (!e.name) return false;
    const end = e.endDate || e.startDate;
    if (!end) return e.mode === 'virtual';
    return new Date(end) >= today;
  });

  const byKey = new Map();
  for (const e of upcoming) {
    e.distancesKm ||= [];
    e.perks ||= [];
    const k = key(e);
    byKey.set(k, byKey.has(k) ? merge(byKey.get(k), e) : e);
  }
  // Second pass: same city + same day = same race, even if names differ ("BYD Karachi Marathon" vs "Karachi Marathon").
  const merged = [];
  for (const e of byKey.values()) {
    const twin = merged.find(
      (m) => m.mode === 'in-person' && e.mode === 'in-person' && m.city && m.city === e.city && m.startDate?.slice(0, 10) === e.startDate?.slice(0, 10) &&
        m.name.toLowerCase().split(/\s+/).some((w) => w.length > 4 && e.name.toLowerCase().includes(w)),
    );
    if (twin) merged[merged.indexOf(twin)] = merge(twin, e);
    else merged.push(e);
  }

  const events = merged
    .map((e) => finalise(e, now))
    .sort((a, b) => (a.startDate || '9999').localeCompare(b.startDate || '9999') || a.name.localeCompare(b.name));

  const payload = {
    generatedAt: now.toISOString(),
    count: events.length,
    counts: {
      pakistan: events.filter((e) => e.mode === 'in-person').length,
      virtual: events.filter((e) => e.mode === 'virtual').length,
      free: events.filter((e) => e.isFree).length,
    },
    sources: report,
    http: httpStats(),
    events,
  };
  return payload;
}

export async function scrapeAndSave(opts) {
  const payload = await scrape(opts);
  // Never overwrite a good feed with an empty one (e.g. offline run).
  if (payload.count === 0) {
    try {
      const prev = JSON.parse(await readFile(OUTPUT, 'utf8'));
      if (prev.count > 0) {
        (opts?.log || console.log)('! scrape returned 0 events; keeping previous feed');
        return prev;
      }
    } catch {}
  }
  const json = JSON.stringify(payload, null, 2);
  await mkdir(dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, json);
  try {
    await mkdir(dirname(APP_FALLBACK), { recursive: true });
    await writeFile(APP_FALLBACK, json); // offline cache bundled into the app
  } catch {}
  return payload;
}

// CLI: node src/scrape.mjs [sourceId ...]
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const only = process.argv.slice(2);
  if (only.length) {
    // Testing a few sources: write to a side file so the real feed is untouched.
    const p = await scrape({ only });
    const out = resolve(ROOT, 'data', 'partial.json');
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, JSON.stringify(p, null, 2));
    console.log(`\n[test] ${p.count} events from ${only.join(', ')} -> ${out}`);
  } else {
    const p = await scrapeAndSave();
    console.log(`\nSaved ${p.count} events (${p.counts.pakistan} Pakistan, ${p.counts.virtual} virtual, ${p.counts.free} free) -> ${OUTPUT}`);
  }
}
