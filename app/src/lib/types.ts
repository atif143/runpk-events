export type Mode = 'in-person' | 'virtual';
export type ShipStatus = 'yes' | 'likely' | 'no' | 'unknown';

export interface Fee {
  min: number;
  max: number;
  currency: string;
  free: boolean;
}

export interface RunEvent {
  id: string;
  name: string;
  mode: Mode;
  city: string;
  country: string | null;
  venue: string | null;
  startDate: string | null;
  endDate: string | null;
  distancesKm: number[];
  distances: string[];
  fee: Fee | null;
  isFree: boolean;
  deadline: string | null;
  registrationUrl: string;
  website: string | null;
  medal: boolean | null;
  perks: string[];
  /** Virtual runs only: can the medal be posted to Pakistan? */
  shipsToPakistan: ShipStatus | null;
  shippingNote: string | null;
  image: string | null;
  organizer: string | null;
  description: string | null;
  status: 'scheduled' | 'cancelled' | 'postponed';
  sources: { name: string; url: string }[];
  lastChecked: string;
}

export interface Feed {
  generatedAt: string;
  count: number;
  counts: { pakistan: number; virtual: number; free: number };
  sources: { source: string; ok: boolean; events?: number; error?: string }[];
  events: RunEvent[];
  refreshing?: boolean;
}

export type DistanceKey = '5K' | '10K' | 'Half' | 'Marathon' | 'Ultra';
export type DateRange = 'all' | 'month' | '3months' | 'year';

export interface Filters {
  query: string;
  city: string | null;
  distances: DistanceKey[];
  dateRange: DateRange;
  mode: 'all' | Mode;
  medalOnly: boolean;
  shipsToPkOnly: boolean;
}

export const EMPTY_FILTERS: Filters = {
  query: '',
  city: null,
  distances: [],
  dateRange: 'all',
  mode: 'all',
  medalOnly: false,
  shipsToPkOnly: false,
};
