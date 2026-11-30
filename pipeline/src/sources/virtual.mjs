// Worldwide virtual runs / challenges that ship physical medals.
import { fetchText, fetchJson } from '../http.mjs';
import { load, pageText, parseDistances, parsePerks, stripHtml, absUrl, jsonLdOfType, shipsToPakistan } from '../extract.mjs';

/** Product/event text wins when it is explicit; otherwise fall back to the shop's shipping policy. */
function shipping(specificText, policy) {
  const own = shipsToPakistan(specificText);
  if (own.status !== 'unknown') return own;
  return policy || own;
}

async function shopPolicy(origin, log) {
  try {
    const $ = load(await fetchText(`${origin}/policies/shipping-policy`));
    return shipsToPakistan(pageText($));
  } catch (e) {
    log(`  ! shipping policy: ${e.message}`);
    return null;
  }
}

const MERCH = /\b(t-?shirt|tee|hoodie|sweatshirt|beanie|hat|cap|socks|ornaments?|stickers?|hangers?|display|bundle pack|gift card|mug|bottle|tank|jacket|leggings|shorts|bag|pin|patch|frame|keychain|magnet|sign|decor|shelf sitter|bib holder|necklace|bracelet)\b/i;
const RACEY = /\b(virtual|challenge|race|run|5k|10k|half marathon|marathon|miles?)\b/i;

/** Shopify shops expose /products.json publicly; each virtual race is a product. */
function shopify({ id, name, origin, max = 60 }) {
  return {
    id,
    name,
    async run({ log, currentYear }) {
      const out = [];
      const policy = await shopPolicy(origin, log);
      log(`  shipping policy -> Pakistan: ${policy?.status ?? 'n/a'}`);
      for (let page = 1; page <= 4; page++) {
        const { products = [] } = await fetchJson(`${origin}/products.json?limit=250&page=${page}`);
        if (!products.length) break;
        for (const p of products) {
          const title = p.title || '';
          const body = stripHtml(p.body_html || '');
          const tags = [].concat(p.tags || []).join(' ');
          if (MERCH.test(title) || !RACEY.test(`${title} ${tags}`)) continue;
          const years = (title.match(/20\d\d/g) || []).map(Number);
          if (years.length && Math.max(...years) < currentYear) continue; // last year's race
          const allPrices = (p.variants || []).map((v) => parseFloat(v.price)).filter((v) => !Number.isNaN(v));
          const prices = allPrices.filter((v) => v > 0);
          const perks = parsePerks(`${title} ${body} ${tags}`);
          if (!perks.includes('medal')) continue; // this section is only for runs that ship a medal
          const free = allPrices.length > 0 && prices.length === 0;
          out.push({
            name: title.replace(/\s*[|–-]\s*(1 Mile|5K|10K).*$/i, '').trim(),
            mode: 'virtual',
            city: null,
            country: null,
            startDate: null, // virtual: run any time in the window
            distancesKm: parseDistances(`${title} ${tags} ${body.slice(0, 600)}`),
            fee: free
              ? { min: 0, max: 0, currency: 'USD', free: true }
              : prices.length
                ? { min: Math.min(...prices), max: Math.max(...prices), currency: 'USD', free: false }
                : null,
            registrationUrl: `${origin}/products/${p.handle}`,
            perks,
            image: p.images?.[0]?.src || null,
            organizer: name,
            description: body.slice(0, 400) || null,
            shipping: shipping(body, policy),
            status: 'scheduled',
            sources: [{ name, url: `${origin}/products/${p.handle}` }],
            updatedAt: p.updated_at,
          });
        }
        if (products.length < 250) break;
      }
      // Newest first, capped so one shop doesn't flood the feed.
      out.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      log(`  ${out.length} virtual races`);
      return out.slice(0, max);
    },
  };
}

export const pacer = shopify({ id: 'pacer', name: 'Pacer Virtual Races', origin: 'https://adventure.mypacer.com' });
export const virtualRunEvent = shopify({ id: 'virtualrunevent', name: 'Virtual Run Events', origin: 'https://virtualrunevent.com' });

// --- The Conqueror: challenge list page; each challenge = a virtual route with a medal.
export const conqueror = {
  id: 'conqueror',
  name: 'The Conqueror',
  async run({ log }) {
    const base = 'https://www.theconqueror.events';
    const $ = load(await fetchText(`${base}/all-challenges`));
    const listShipping = shipsToPakistan(pageText($));
    const seen = new Map();
    $('a[href*="/challenge/"]').each((_, a) => {
      const href = absUrl($(a).attr('href'), base);
      const text = $(a).text().replace(/\s+/g, ' ').trim();
      if (!seen.has(href) || text.length > seen.get(href).length) seen.set(href, text);
    });
    const out = [];
    for (const [url, text] of seen) {
      // "NEWOrientExpress152 km or 3115 km13 PostcardsSelect" -> name + distances
      const km = [...text.matchAll(/([\d,]+)\s*km/gi)].map((m) => parseInt(m[1].replace(/,/g, ''), 10));
      let nameTxt = text.replace(/^(NEW|-?\d+% OFF\s*\d+ Challenges? Bundle|\d+ \+ \d+ FREE\d+ Challenges Bundle)/i, '').replace(/[\d,]+\s*km.*$/i, '').trim();
      nameTxt = nameTxt.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/™/g, '');
      if (!nameTxt) continue;
      let fee = null;
      let image = null;
      let ship = listShipping;
      try {
        const $p = load(await fetchText(url));
        ship = shipping(pageText($p), listShipping);
        const product = jsonLdOfType($p, 'Product')[0];
        const offer = [].concat(product?.offers || [])[0];
        if (offer?.price) fee = { min: +offer.price, max: +(offer.highPrice || offer.price), currency: offer.priceCurrency || 'USD', free: false };
        image = $p('meta[property="og:image"]').attr('content') || null;
      } catch (e) {
        log(`  ! ${url}: ${e.message}`);
      }
      out.push({
        name: `The Conqueror: ${nameTxt}`,
        mode: 'virtual',
        startDate: null,
        distancesKm: km.filter((k) => k > 0),
        fee,
        registrationUrl: url,
        perks: ['medal', 'certificate'],
        image,
        organizer: 'The Conqueror',
        description: `Virtual distance challenge (${km.join(' or ')} km). Run, walk or cycle at your own pace and earn a physical finisher medal.`,
        shipping: ship,
        status: 'scheduled',
        sources: [{ name: this.name, url }],
      });
    }
    log(`  ${out.length} challenges`);
    return out;
  },
};

// --- World Run: single seasonal virtual event; read window, distances and price from the page.
export const worldRun = {
  id: 'worldrun',
  name: 'World Run',
  async run() {
    const url = 'https://worldrunevents.com/';
    const $ = load(await fetchText(url));
    const text = pageText($);
    const title = $('title').text().split('|')[0].trim();
    const win = text.match(/(\d{1,2})\s+(\w+)\s*(?:—|-|to|and)\s*(\d{1,2})\s+(\w+)\s+(20\d\d)/i) ||
      text.match(/between\s+(\d{1,2})\s+(\w+)\s+and\s+(\d{1,2})\s+(\w+)\s+(20\d\d)/i);
    const d = (day, mon, yr) => new Date(`${day} ${mon} ${yr} 12:00 UTC`).toISOString();
    const prices = [...text.matchAll(/RM\s?([\d.]+)/g)].map((m) => parseFloat(m[1]));
    return [
      {
        name: title || 'World Run',
        mode: 'virtual',
        startDate: win ? d(win[1], win[2], win[5]) : null,
        endDate: win ? d(win[3], win[4], win[5]) : null,
        distancesKm: parseDistances(text),
        fee: prices.length ? { min: Math.min(...prices), max: Math.max(...prices), currency: 'MYR', free: false } : null,
        registrationUrl: url,
        perks: parsePerks(text),
        organizer: 'World Run',
        description: text.match(/Run anywhere[^.]*\.[^.]*\./)?.[0] || null,
        shipping: shipsToPakistan(text),
        status: 'scheduled',
        sources: [{ name: this.name, url }],
      },
    ];
  },
};

// --- RunSignup public REST API: open virtual races that mention a medal.
export const runSignup = {
  id: 'runsignup',
  name: 'RunSignup',
  async run({ log, now }) {
    const today = now.toISOString().slice(0, 10);
    const out = [];
    const mdy = (s) => {
      const m = String(s || '').match(/(\d\d)\/(\d\d)\/(\d{4})/);
      return m ? `${m[3]}-${m[1]}-${m[2]}` : null;
    };
    for (let page = 1; page <= 6; page++) {
      const url = `https://runsignup.com/Rest/races?format=json&events=T&race_headings=F&race_links=F&include_waiver=F&search=virtual&only_races_with_results=F&results_per_page=250&page=${page}&start_date=${today}&sort=date+ASC`;
      const { races = [] } = await fetchJson(url);
      if (!races.length) break;
      for (const { race: r } of races) {
        const end = mdy(r.next_end_date) || mdy(r.next_date);
        if (!end || end < today || r.is_registration_open !== 'T' || r.is_private_race === 'T') continue;
        const evs = (r.events || []).filter((e) => e.event_type === 'virtual_race');
        if (!evs.length) continue;
        const text = `${stripHtml(r.description || '')} ${evs.map((e) => e.details || '').join(' ')}`;
        const perks = parsePerks(text);
        if (!perks.includes('medal')) continue;
        const fees = evs
          .flatMap((e) => e.registration_periods || [])
          .map((p) => parseFloat(String(p.race_fee || '').replace(/[$,]/g, '')))
          .filter((v) => !Number.isNaN(v));
        const start = mdy(r.next_date);
        out.push({
          name: r.name,
          mode: 'virtual',
          startDate: start ? `${start}T12:00:00.000Z` : null,
          endDate: end ? `${end}T12:00:00.000Z` : null,
          distancesKm: parseDistances(`${r.name} ${evs.map((e) => `${e.name} ${e.distance || ''}`.replace(/(\d+(?:\.\d+)?)\s*Miles?/gi, (_, n) => `${(+n * 1.609).toFixed(1)} km`)).join(' ')}`),
          fee: fees.length ? { min: Math.min(...fees), max: Math.max(...fees), currency: 'USD', free: Math.max(...fees) === 0 } : null,
          registrationUrl: r.url,
          perks,
          image: r.logo_url || null,
          organizer: 'RunSignup',
          description: text.slice(0, 400),
          shipping: shipsToPakistan(text),
          status: 'scheduled',
          sources: [{ name: this.name, url: r.url }],
        });
      }
      if (races.length < 250) break;
    }
    log(`  ${out.length} open virtual races with medals`);
    return out.slice(0, 120);
  },
};

export const virtualSources = [conqueror, pacer, virtualRunEvent, worldRun, runSignup];
