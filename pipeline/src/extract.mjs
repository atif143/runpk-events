// Generic extraction helpers: JSON-LD events, page text, distances, fees, perks, dates.
import * as cheerio from 'cheerio';

export const load = (html) => cheerio.load(html);

/** All schema.org Event-like objects in a page's JSON-LD. */
export function jsonLdEvents($) {
  const out = [];
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(visit);
    const t = [].concat(node['@type'] || []);
    if (t.some((x) => /Event$/i.test(String(x)))) out.push(node);
    if (node['@graph']) visit(node['@graph']);
  };
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      visit(JSON.parse($(el).text()));
    } catch {
      /* malformed JSON-LD: ignore */
    }
  });
  return out;
}

export function jsonLdOfType($, type) {
  const out = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const j = JSON.parse($(el).text());
      for (const n of [].concat(j['@graph'] || j)) if ([].concat(n['@type']).includes(type)) out.push(n);
    } catch {}
  });
  return out;
}

/** Visible page text, whitespace-collapsed. */
export function pageText($) {
  const c = $.root().clone();
  c.find('script,style,noscript,svg').remove();
  // Re-parse with a space between tags so "<b>2027</b><p>Race day" doesn't become "2027Race day".
  const spaced = cheerio.load(c.html().replace(/></g, '> <'));
  let text = spaced.root().text().replace(/\s+/g, ' ').trim();
  // FAQ JSON-LD often holds the deadline / fee sentences; include its answers.
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const j = JSON.parse($(el).text());
      if (j['@type'] === 'FAQPage')
        for (const q of j.mainEntity || []) text += ` ${q.name} ${stripHtml(q.acceptedAnswer?.text || '')}`;
    } catch {}
  });
  return text;
}

export const stripHtml = (s = '') =>
  cheerio.load(`<div>${s}</div>`)('div').text().replace(/\s+/g, ' ').trim();

// ---------- distances ----------
const STD = [
  [/\b(full[\s-]*marathon|42(\.2\d*)?\s*k(m|ms)?\b|26\.2\b)/i, 42.2],
  [/\b(half[\s-]*marathon|21(\.\d+)?\s*k(m|ms)?\b|13\.1\b)/i, 21.1],
  [/\b(10\s*k(m|ms)?|10\s*kilomet)/i, 10],
  [/\b(5\s*k(m|ms)?|5\s*kilomet)/i, 5],
  [/\b(1\s*mile)\b/i, 1.6],
  [/\b(ultra|backyard|50\s*k(m)?|100\s*k(m)?)\b/i, 50],
];

/** Pull standard race distances (km) out of free text. */
export function parseDistances(text = '') {
  const set = new Set();
  for (const [re, km] of STD) if (re.test(text)) set.add(km);
  // explicit "15 km", "3km" etc.
  for (const m of text.matchAll(/(?<![\d.,])(\d{1,4}(?:\.\d{1,3})?)\s*(?:km|kms|k)\b/gi)) {
    const v = parseFloat(m[1]);
    if (v >= 1 && v <= 5000) set.add(snap(v));
  }
  if (/\bmarathon\b/i.test(text) && !/half|relay/i.test(text) && set.size === 0) set.add(42.2);
  return [...set].sort((a, b) => a - b);
}

const snap = (v) => {
  if (Math.abs(v - 42.195) < 0.5) return 42.2;
  if (Math.abs(v - 21.1) < 0.5) return 21.1;
  return Math.round(v * 10) / 10;
};

export function distanceLabel(km, mode = 'in-person') {
  if (km === 42.2) return 'Marathon';
  if (km === 21.1) return 'Half';
  if (km === 1.6) return '1 Mile';
  if (km > 43) return mode === 'virtual' ? `${Math.round(km).toLocaleString('en-US')} km` : 'Ultra';
  return `${km % 1 === 0 ? km : km.toFixed(1)}K`;
}

// ---------- money ----------
export function parseFeeText(text = '') {
  const free = /\b(free (entry|registration|of cost|participation)|registration is free|no (entry|registration) fee|entry is free|free run|free for all)\b/i.test(
    text,
  );
  const amounts = [];
  for (const m of text.matchAll(/\b(?:PKR|Rs\.?|Rs)\s*([\d,]{3,7})\b|\b([\d,]{3,7})\s*(?:PKR|rupees)\b/gi)) {
    const v = parseInt((m[1] || m[2]).replace(/,/g, ''), 10);
    if (v >= 100 && v <= 100000) amounts.push(v);
  }
  return { free, amounts };
}

export function feeFromOffers(offers, fallbackCurrency) {
  const list = [].concat(offers || []);
  const prices = [];
  let currency = fallbackCurrency || null;
  for (const o of list) {
    if (o.priceCurrency) currency = o.priceCurrency;
    for (const k of ['price', 'lowPrice', 'highPrice']) {
      const v = parseFloat(String(o[k] ?? '').replace(/,/g, ''));
      if (!Number.isNaN(v)) prices.push(v);
    }
  }
  if (!prices.length) return null;
  return { min: Math.min(...prices), max: Math.max(...prices), currency: currency || 'PKR' };
}

// ---------- perks ----------
export function parsePerks(text = '') {
  const perks = new Set();
  if (/\bmedal/i.test(text)) perks.add('medal');
  if (/\b(t-?shirt|tee\b|jersey|singlet)/i.test(text)) perks.add('t-shirt');
  if (/\b(goodie|goody|gift|giveaway|swag|race kit|hamper)/i.test(text)) perks.add('gifts');
  if (/\b(certificate|e-?cert)/i.test(text)) perks.add('certificate');
  if (/\b(bib)\b/i.test(text)) perks.add('bib');
  if (/\b(refreshment|breakfast|hydration)/i.test(text)) perks.add('refreshments');
  if (/\b(timing chip|chip[- ]timed|chip timing)/i.test(text)) perks.add('chip timing');
  return [...perks];
}

// ---------- medal shipping to Pakistan ----------
/**
 * Reads shipping text and decides if a medal can be posted to Pakistan.
 * yes = names Pakistan or says worldwide/global; likely = "international"/"most countries";
 * no = excludes Pakistan or US/domestic only; unknown = nothing said.
 */
export function shipsToPakistan(text = '') {
  const sentence = (re) => {
    const m = text.match(new RegExp(`[^.!?]{0,140}${re.source}[^.!?]{0,140}`, 'i'));
    return m ? m[0].trim().replace(/\s+/g, ' ').slice(0, 220) : null;
  };
  const exclude = /(?:except|excluding|not (?:ship|deliver)\w*(?: to)?|cannot (?:ship|deliver)|unable to (?:ship|deliver)|restricted)[^.]{0,80}pakistan|pakistan[^.]{0,40}(?:excluded|not (?:available|supported|eligible))/i;
  if (exclude.test(text)) return { status: 'no', note: sentence(/pakistan/) };
  if (/(?:ship|deliver|post)\w*[^.]{0,60}pakistan|pakistan[^.]{0,40}(?:\d+\s*-\s*\d+\s*(?:business )?days)/i.test(text))
    return { status: 'yes', note: sentence(/pakistan/) };
  const usOnly = /(?:(?:us|u\.s\.|usa|united states|continental us|domestic)(?: addresses)? only|only (?:ship|deliver)\w* (?:with)?in the (?:us|u\.s\.|usa|united states)|anywhere (?:in|within) the (?:us|u\.s\.|usa|united states|lower 48)|(?:do not|don't|cannot) ship (?:internationally|outside)|no international (?:shipping|orders))/i;
  const worldwide = /(?:ship|deliver|post)\w*\s+(?:(?:free|medals?)\s+)?(?:worldwide|globally|anywhere in the world|to (?:all|every) countr|internationally to all)|worldwide (?:shipping|delivery)|global (?:shipping|delivery)|free international shipping/i;
  if (worldwide.test(text) && !usOnly.test(text)) return { status: 'yes', note: sentence(worldwide) };
  if (usOnly.test(text)) return { status: 'no', note: sentence(usOnly) };
  const intl = /most (?:of the )?countries|multiple countries|many countries|international (?:shipping|orders|delivery)|ship\w* internationally|outside (?:the )?(?:us|usa|united states)|other countries/i;
  if (intl.test(text)) return { status: 'likely', note: sentence(intl) };
  return { status: 'unknown', note: null };
}

// ---------- dates ----------
const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec';

/** First "17 January 2027" / "January 17, 2027" / "3rd January 2027" in text -> YYYY-MM-DD. */
export function parseDateText(text = '') {
  const a = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS})\\.?,?\\s+(20\\d\\d)\\b`, 'i'));
  const b = text.match(new RegExp(`\\b(${MONTHS})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d\\d)\\b`, 'i'));
  const m = a ? [a[1], a[2], a[3]] : b ? [b[2], b[1], b[3]] : null;
  if (!m) return null;
  const d = new Date(`${m[0]} ${m[1]} ${m[2]} 12:00 UTC`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** "Registration closes on 16 January 2027" style deadlines. */
export function parseDeadline(text = '') {
  const m = text.match(
    /(registration|entries|registrations)\s+(close|closes|closing|ends|deadline)[^.]{0,20}?(on|by|:)?\s*([^.]{4,40})/i,
  );
  return m ? parseDateText(m[4]) : null;
}

export const toIsoDate = (s) => {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export const absUrl = (href, base) => {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
};
