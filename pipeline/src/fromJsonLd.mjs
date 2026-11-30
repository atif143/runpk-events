// Turn a schema.org Event (+ the page's visible text) into our raw event shape.
import {
  parseDistances,
  feeFromOffers,
  parseFeeText,
  parsePerks,
  parseDeadline,
  toIsoDate,
  stripHtml,
} from './extract.mjs';

const PK_CITIES = [
  'Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta',
  'Sialkot', 'Gujranwala', 'Hyderabad', 'Sukkur', 'Bahawalpur', 'Abbottabad', 'Murree', 'Hunza',
  'Skardu', 'Gilgit', 'Gwadar', 'Sargodha', 'Mardan', 'Swat', 'Nathia Gali', 'Chitral', 'Larkana',
  'Sahiwal', 'Okara', 'Jhelum', 'Gujrat', 'Kasur', 'Mirpur', 'Muzaffarabad', 'Taxila', 'Wah',
];
export { PK_CITIES };

export function guessCity(...texts) {
  const t = texts.filter(Boolean).join(' ');
  return PK_CITIES.find((c) => new RegExp(`\\b${c}\\b`, 'i').test(t)) || null;
}

export function isPakistan(ev, text = '') {
  const addr = [].concat(ev.location || []).map((l) => l?.address || {});
  const country = addr.map((a) => (typeof a === 'string' ? a : a.addressCountry?.name || a.addressCountry || '')).join(' ');
  if (/\b(PK|Pakistan)\b/i.test(country)) return true;
  return !!guessCity(ev.location?.name, ev.name, text.slice(0, 2000)) && /pakistan/i.test(text);
}

export function fromJsonLd(ev, { pageUrl, text = '', source }) {
  const loc = [].concat(ev.location || [])[0] || {};
  const address = typeof loc.address === 'object' ? loc.address : {};
  const description = stripHtml(ev.description || '');
  const subNames = [].concat(ev.subEvent || []).map((s) => `${s.name || ''} ${s.distance?.value ? s.distance.value + ' km' : ''}`);
  const offerNames = [].concat(ev.offers || []).map((o) => o.name || '');
  const distText = [ev.name, description, ...subNames, ...offerNames].join(' | ');
  const feeText = parseFeeText(`${description} ${text}`);
  const offers = [].concat(ev.offers || []);
  const adultOffers = offers.filter((o) => !/kid|child|junior/i.test(o.name || ''));
  let fee = feeFromOffers(adultOffers.length ? adultOffers : offers);
  // Drop kids-only lowest price if adult offers exist, keep range honest.
  if (fee && fee.min === 0 && fee.max === 0) fee = { ...fee, free: true };
  const online = /Online/i.test(ev.eventAttendanceMode || '') || /virtual/i.test(ev.name || '');

  return {
    name: (ev.name || '').replace(/\s+—\s+.*$/, '').trim(),
    mode: online ? 'virtual' : 'in-person',
    city: online ? null : address.addressLocality || guessCity(loc.name, ev.name, description) || null,
    country: online ? null : 'Pakistan',
    venue: loc.name && !/^[A-Za-z ]+, (PK|Pakistan)$/i.test(loc.name) ? loc.name : null,
    startDate: toIsoDate(ev.startDate),
    endDate: toIsoDate(ev.endDate),
    distancesKm: parseDistances(distText),
    fee: fee
      ? { ...fee, free: fee.max === 0 }
      : feeText.free
        ? { min: 0, max: 0, currency: 'PKR', free: true }
        : feeText.amounts.length
          ? { min: Math.min(...feeText.amounts), max: Math.max(...feeText.amounts), currency: 'PKR', free: false }
          : null,
    deadline: parseDeadline(text) || null,
    registrationUrl: [].concat(ev.offers || [])[0]?.url || ev.url || pageUrl,
    perks: parsePerks(`${description} ${text}`),
    image: [].concat(ev.image || [])[0]?.url || [].concat(ev.image || [])[0] || null,
    organizer: ev.organizer?.name || null,
    description: description.slice(0, 400) || null,
    status: /Cancelled/i.test(ev.eventStatus || '') ? 'cancelled' : /Postponed/i.test(ev.eventStatus || '') ? 'postponed' : 'scheduled',
    sources: [{ name: source, url: pageUrl }],
  };
}
