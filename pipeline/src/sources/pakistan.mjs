// Pakistan in-person race sources. Each source discovers event pages live, then parses them.
import { fetchText } from '../http.mjs';
import { load, jsonLdEvents, pageText, absUrl, parseDateText, parseDistances, parsePerks, parseDeadline } from '../extract.mjs';
import { fromJsonLd, isPakistan, PK_CITIES, guessCity } from '../fromJsonLd.mjs';

const RUN_WORDS = /\b(run|runs|running|marathon|5\s?k|10\s?k|21\s?k|race|dash|ultra|jog|duathlon|triathlon)\b/i;
const NOT_RUN = /\b(hike|hiking|trek|backpacking|cycling tour|tour|trip|camp|concert|seminar|workshop)\b/i;

const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);

/** Fetch an event page and return every Event in its JSON-LD as raw events. */
async function eventsFromPage(url, source, { requirePk = true } = {}) {
  const $ = load(await fetchText(url));
  const text = pageText($);
  return jsonLdEvents($)
    .filter((e) => !requirePk || isPakistan(e, text))
    .map((e) => fromJsonLd(e, { pageUrl: url, text, source }));
}

async function each(urls, fn, log) {
  const out = [];
  for (const u of urls) {
    try {
      out.push(...(await fn(u)));
    } catch (e) {
      log(`  ! ${u}: ${e.message}`);
    }
  }
  return out;
}

// --- Islamabad Run With Us: sitemap lists every event page; pages carry SportsEvent JSON-LD.
export const irwu = {
  id: 'irwu',
  name: 'Islamabad Run With Us',
  async run({ log, currentYear }) {
    const urls = locs(await fetchText('https://islamabadrunwithus.com/sitemap.xml')).filter((u) => {
      if (!u.includes('/event/view/')) return false;
      const y = u.match(/20\d\d/);
      return !y || +y[0] >= currentYear; // skip past editions without fetching them
    });
    log(`  ${urls.length} candidate pages`);
    return each(urls, (u) => eventsFromPage(u, this.name), log);
  },
};

// --- Sunday Marathon: country page has an ItemList of race pages with SportsEvent JSON-LD.
export const sundayMarathon = {
  id: 'sundaymarathon',
  name: 'Sunday Marathon',
  async run({ log }) {
    const $ = load(await fetchText('https://sundaymarathon.com/marathons/pakistan'));
    const urls = new Set();
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const j = JSON.parse($(el).text());
        if (j['@type'] === 'ItemList') for (const it of j.itemListElement || []) if (it.url) urls.add(it.url);
      } catch {}
    });
    $('a[href*="/marathon/"]').each((_, a) => urls.add(absUrl($(a).attr('href'), 'https://sundaymarathon.com')));
    log(`  ${urls.size} race pages`);
    return each([...urls], (u) => eventsFromPage(u, this.name), log);
  },
};

// --- Finishers: Pakistan destination page links to event pages with Event JSON-LD.
export const finishers = {
  id: 'finishers',
  name: 'Finishers',
  async run({ log }) {
    const base = 'https://www.finishers.com';
    const $ = load(await fetchText(`${base}/en/destinations/asia/pakistan`));
    const urls = new Set();
    $('a[href*="/event/"]').each((_, a) => urls.add(absUrl($(a).attr('href'), base)));
    log(`  ${urls.size} event pages`);
    return each([...urls], async (u) => {
      const evs = await eventsFromPage(u, this.name);
      // Finishers wraps the organiser's own site in /external?url=… — unwrap it as the registration link.
      const $p = load(await fetchText(u));
      const ext = $p('a[href*="/external?url="][href*="type=website"]').attr('href');
      const official = ext ? new URL(ext, base).searchParams.get('url') : null;
      return evs.map((e) => (official ? { ...e, registrationUrl: official, website: official } : e));
    }, log);
  },
};

// --- Endorphins Running: race sitemap filtered to Pakistani city slugs; pages carry SportsEvent JSON-LD.
export const endorphins = {
  id: 'endorphins',
  name: 'Endorphins Running',
  async run({ log, currentYear }) {
    const all = locs(await fetchText('https://endorphinsrunning.com/sitemap-races.xml'));
    const cityRe = new RegExp(`/races/[^/]*(${PK_CITIES.map((c) => c.toLowerCase().replace(/\s+/g, '-')).join('|')})[^/]*(/\\d{4})?$`);
    const urls = all.filter((u) => {
      if (!cityRe.test(u)) return false;
      const y = u.match(/\/(\d{4})$/);
      return !y || +y[1] >= currentYear;
    });
    log(`  ${urls.length} race pages`);
    return each(urls, (u) => eventsFromPage(u, this.name), log);
  },
};

// --- allevents.in: city listing pages; keep only running events, then read each event's JSON-LD.
export const allevents = {
  id: 'allevents',
  name: 'AllEvents',
  cities: ['lahore', 'karachi', 'islamabad', 'rawalpindi', 'faisalabad', 'multan', 'peshawar'],
  async run({ log }) {
    const urls = new Set();
    for (const city of this.cities) {
      for (const cat of ['marathons', 'sports']) {
        try {
          const $ = load(await fetchText(`https://allevents.in/${city}/${cat}`));
          $('a[href]').each((_, a) => {
            const href = $(a).attr('href') || '';
            const title = `${$(a).text()} ${href}`;
            if (new RegExp(`allevents\\.in/${city}/[a-z0-9-]+/\\d{6,}`).test(href) && RUN_WORDS.test(title) && !NOT_RUN.test(title))
              urls.add(href.split('?')[0]);
          });
        } catch (e) {
          log(`  ! ${city}/${cat}: ${e.message}`);
        }
      }
    }
    log(`  ${urls.size} running events`);
    return each([...urls], async (u) => {
      const evs = await eventsFromPage(u, this.name, { requirePk: false });
      return evs.filter((e) => RUN_WORDS.test(e.name) && !NOT_RUN.test(e.name)).map((e) => ({ ...e, city: e.city || guessCity(u) }));
    }, log);
  },
};

// --- Organiser sites without JSON-LD: read date, distances and fees from page text.
function organiserPage({ id, name, url: home, discover, eventName, city, registration }) {
  return {
    id,
    name,
    async run() {
      let url = home;
      if (discover) {
        // Follow the homepage's link to the current edition, so next year's page is found automatically.
        const $h = load(await fetchText(home));
        const links = $h('a[href]').map((_, a) => absUrl($h(a).attr('href'), home)).get().filter((h) => discover.test(h));
        links.sort((a, b) => +(b.match(/20\d\d/) || [0])[0] - +(a.match(/20\d\d/) || [0])[0]);
        if (links[0]) url = links[0];
      }
      const $ = load(await fetchText(url));
      const text = pageText($);
      const title = $('title').text().trim();
      const year = (title.match(/20\d\d/) || text.match(/20\d\d/) || [])[0];
      const raceDay = text.match(/\b(race day|event date|date)\b\s*:?\s*([^|]{0,60})/i);
      const startDate = parseDateText(raceDay ? raceDay[2] : '') || parseDateText(text);
      // Fees: "PKR"-style tables like "Full Marathon 3,000 4,000 5,000"
      const feeNums = [...text.matchAll(/(?:Full Marathon|Half Marathon|5\s?K[A-Za-z ]{0,15}|10\s?K[A-Za-z ]{0,15})\s+((?:\d{1,2},\d{3}\s*){1,4})/gi)]
        .flatMap((m) => m[1].trim().split(/\s+/))
        .map((n) => parseInt(n.replace(/,/g, ''), 10))
        .filter((n) => n >= 300 && n <= 50000);
      const regLink =
        $('a').filter((_, a) => /register/i.test($(a).text())).map((_, a) => absUrl($(a).attr('href'), url)).get().find((h) => h && !h.endsWith('#')) ||
        registration ||
        url;
      return [
        {
          name: `${eventName}${year ? ' ' + year : ''}`,
          mode: 'in-person',
          city,
          country: 'Pakistan',
          startDate: startDate ? `${startDate}T00:00:00.000Z` : null,
          distancesKm: parseDistances(text),
          fee: feeNums.length ? { min: Math.min(...feeNums), max: Math.max(...feeNums), currency: 'PKR', free: false } : null,
          deadline: parseDeadline(text),
          registrationUrl: regLink,
          website: url,
          perks: parsePerks(text),
          status: 'scheduled',
          sources: [{ name, url }],
        },
      ];
    },
  };
}

export const lahoreMarathon = organiserPage({
  id: 'lahore-marathon',
  name: 'Lahore Marathon (official)',
  url: 'https://lahore-marathon.com/',
  discover: /lahore-marathon\.com\/events\/[a-z0-9-]+$/,
  eventName: 'Lahore Marathon',
  city: 'Lahore',
});

export const karachiMarathon = organiserPage({
  id: 'karachi-marathon',
  name: 'Karachi Marathon (official)',
  url: 'https://www.karachimarathon.org/',
  eventName: 'Karachi Marathon',
  city: 'Karachi',
});

export const pakistanSources = [irwu, sundayMarathon, finishers, endorphins, allevents, lahoreMarathon, karachiMarathon];
