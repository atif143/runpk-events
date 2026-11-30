import type { RunEvent, Fee, ShipStatus } from './types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Event dates are shown in Pakistan time (UTC+5). */
export function pkDate(iso: string): Date {
  return new Date(new Date(iso).getTime() + 5 * 3600 * 1000);
}

export function formatDate(iso: string | null, withDay = true): string {
  if (!iso) return '';
  const d = pkDate(iso);
  const s = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return withDay ? `${DAYS[d.getUTCDay()]}, ${s}` : s;
}

export function dateBadge(iso: string | null): { day: string; month: string } | null {
  if (!iso) return null;
  const d = pkDate(iso);
  return { day: String(d.getUTCDate()), month: MONTHS[d.getUTCMonth()].toUpperCase() };
}

export function whenText(e: RunEvent): string {
  if (e.mode === 'virtual') {
    if (e.startDate && e.endDate) return `${formatDate(e.startDate, false)} – ${formatDate(e.endDate, false)}`;
    if (e.endDate) return `Finish by ${formatDate(e.endDate, false)}`;
    return 'Run any time';
  }
  return e.startDate ? formatDate(e.startDate) : 'Date TBA';
}

export function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
}

export function countdown(iso: string | null): string | null {
  const d = daysUntil(iso);
  if (d === null) return null;
  if (d < 0) return null;
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d < 60) return `In ${d} days`;
  return `In ${Math.round(d / 30)} months`;
}

const SYMBOL: Record<string, string> = { PKR: 'Rs ', USD: '$', GBP: '£', EUR: '€', MYR: 'RM ' };

export function money(n: number, currency: string) {
  const sym = SYMBOL[currency] ?? `${currency} `;
  const v = currency === 'PKR' ? Math.round(n).toLocaleString('en-US') : n % 1 === 0 ? String(n) : n.toFixed(2);
  return `${sym}${v}`;
}

export function feeText(fee: Fee | null): string {
  if (!fee) return 'Fee: see site';
  if (fee.free || fee.max === 0) return 'Free';
  if (fee.min === fee.max) return money(fee.min, fee.currency);
  return `${money(fee.min, fee.currency)} – ${money(fee.max, fee.currency)}`;
}

/** Short label + tone for "does the medal ship to Pakistan". */
export function shipInfo(status: ShipStatus | null): { short: string; long: string; tone: 'good' | 'warn' | 'bad' | 'muted' } | null {
  switch (status) {
    case 'yes':
      return { short: 'Ships to PK', long: 'Yes, ships worldwide incl. Pakistan', tone: 'good' };
    case 'likely':
      return { short: 'Intl shipping', long: 'Likely: ships internationally (Pakistan not named)', tone: 'warn' };
    case 'no':
      return { short: 'No PK shipping', long: 'No: organiser ships only to certain countries', tone: 'bad' };
    case 'unknown':
      return { short: 'Shipping ?', long: 'Not stated, ask the organiser before paying', tone: 'muted' };
    default:
      return null;
  }
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function timeAgo(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
