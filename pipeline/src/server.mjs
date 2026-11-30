// Events API: serves the latest scrape, refreshes on a schedule and on demand.
//   GET  /api/events          -> latest feed (triggers background refresh if stale)
//   POST /api/refresh         -> scrape now, return fresh feed (waits; ~2-5 min)
//   GET  /api/health          -> status of last run
import express from 'express';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { scrapeAndSave, OUTPUT } from './scrape.mjs';

const PORT = +(process.env.PORT || 4000);
const REFRESH_HOURS = +(process.env.REFRESH_HOURS || 6);
const STALE_MS = REFRESH_HOURS * 3600 * 1000;

let feed = null;
let running = null; // in-flight scrape promise
let lastError = null;

async function loadSaved() {
  try {
    feed = JSON.parse(await readFile(OUTPUT, 'utf8'));
  } catch {
    feed = null;
  }
}

function refresh(reason) {
  if (running) return running;
  console.log(`[${new Date().toISOString()}] scrape started (${reason})`);
  running = scrapeAndSave({ log: (m) => console.log(m) })
    .then((p) => {
      feed = p;
      lastError = null;
      console.log(`[${new Date().toISOString()}] scrape done: ${p.count} events`);
      return p;
    })
    .catch((e) => {
      lastError = e.message;
      console.error('scrape failed', e);
      return feed;
    })
    .finally(() => (running = null));
  return running;
}

const isStale = () => !feed || Date.now() - new Date(feed.generatedAt).getTime() > STALE_MS;

const app = express();
app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/api/events', async (req, res) => {
  if (!feed) await refresh('first request');
  else if (isStale()) refresh('stale');
  res.set('Cache-Control', 'no-cache');
  res.json({ ...feed, refreshing: !!running });
});

app.post('/api/refresh', async (req, res) => {
  const p = await refresh('manual');
  res.json({ ...p, refreshing: false });
});

app.get('/api/health', (req, res) =>
  res.json({ ok: !!feed, generatedAt: feed?.generatedAt, count: feed?.count, refreshing: !!running, lastError, sources: feed?.sources }),
);

await loadSaved();
app.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log(`Events API on http://localhost:${PORT}/api/events`);
  for (const ip of ips) console.log(`  on your Wi-Fi: http://${ip}:${PORT}/api/events`);
  if (isStale()) refresh('startup');
});
setInterval(() => isStale() && refresh('schedule'), 15 * 60 * 1000);
