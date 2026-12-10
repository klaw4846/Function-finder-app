import { Category, Coords, Event } from '../types';
import { dropRepeatShowtimes } from './mergeEvents';

// Real events from the SeatGeek Platform API (https://developer.seatgeek.com).
// The client ID comes from .env.local. Like the Ticketmaster key, it ends up inside the app,
// which is fine for testing; move these requests behind a server before publishing.
const clientId = process.env.EXPO_PUBLIC_SEATGEEK_CLIENT_ID;

export const seatgeekEnabled = Boolean(clientId);

const API_URL = 'https://api.seatgeek.com/2/events';
const DAYS_AHEAD = 14;
const DEFAULT_LENGTH_HOURS = 3;
const CACHE_MS = 10 * 60_000;

// Only the parts of SeatGeek's response that the app uses.
type SgPerformer = { name?: string; image?: string | null; images?: { huge?: string } };
export type SgEvent = {
  id: number;
  title: string;
  url?: string;
  description?: string;
  type?: string;
  /** Times are UTC but written without a "Z", like "2026-11-08T03:00:00". */
  datetime_utc?: string;
  enddatetime_utc?: string | null;
  datetime_tbd?: boolean;
  time_tbd?: boolean;
  taxonomies?: { name: string }[];
  performers?: SgPerformer[];
  venue?: {
    name?: string;
    address?: string;
    extended_address?: string;
    location?: { lat?: number; lon?: number };
  };
  stats?: { lowest_price?: number | null; highest_price?: number | null };
};

/** Picks the closest of the app's categories from SeatGeek's event type and taxonomies. */
export function categoryFor(event: SgEvent): Category {
  const names = [event.type, ...(event.taxonomies ?? []).map((t) => t.name), event.title].filter(Boolean).join(' ');
  if (/party|nightlife|club night|rave/i.test(names)) return 'party';
  if (/food|wine|beer|culinary|tasting/i.test(names)) return 'food';
  if (/concert|music|festival|band/i.test(names)) return 'music';
  if (/theater|theatre|broadway|comedy|classical|dance|opera|film|cirque|family/i.test(names)) return 'arts';
  if (/sports|nba|nfl|mlb|nhl|mls|ncaa|soccer|football|basketball|baseball|hockey|fight|wrestling|racing|golf|tennis/i.test(names)) {
    return 'sports';
  }
  return 'other';
}

const utc = (time: string) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(time) ? time : `${time}Z`);

/** Converts one SeatGeek event. Returns null when it's missing a time or location. */
export function eventFromSeatgeek(sg: SgEvent): Event | null {
  const venue = sg.venue;
  const latitude = venue?.location?.lat;
  const longitude = venue?.location?.lon;
  // "To be decided" times would show as midnight, so leave those out.
  if (!sg.datetime_utc || sg.datetime_tbd || sg.time_tbd) return null;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;

  const start = utc(sg.datetime_utc);
  const end = sg.enddatetime_utc
    ? utc(sg.enddatetime_utc)
    : new Date(start.getTime() + DEFAULT_LENGTH_HOURS * 3_600_000);
  const low = sg.stats?.lowest_price ?? null;
  const high = sg.stats?.highest_price ?? low;
  const performer = sg.performers?.find((p) => p.images?.huge || p.image);

  return {
    id: `sg:${sg.id}`,
    source: 'seatgeek',
    title: sg.title,
    category: categoryFor(sg),
    description: sg.description ?? '',
    venueName: venue?.name ?? 'Venue',
    address: [venue?.address, venue?.extended_address].filter(Boolean).join(', '),
    latitude,
    longitude,
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    // SeatGeek's prices come from resale listings; with none listed yet the price is unknown.
    price: low !== null && high !== null ? { min: low, max: Math.max(low, high), currency: 'USD' } : undefined,
    ticketUrl: sg.url,
    imageUrl: performer?.images?.huge ?? performer?.image ?? undefined,
  };
}

/** SeatGeek filters by UTC time written without a "Z". */
const sgTime = (date: Date) => date.toISOString().replace(/\.\d{3}Z$/, '');

const cache = new Map<string, { at: number; events: Event[] }>();

export async function getSeatgeekEventsNear(center: Coords, radiusKm: number, now: Date): Promise<Event[]> {
  if (!clientId) return [];
  const key = `${center.latitude.toFixed(3)},${center.longitude.toFixed(3)},${radiusKm}`;
  const cached = cache.get(key);
  if (cached && now.getTime() - cached.at < CACHE_MS) return cached.events;

  const params = new URLSearchParams({
    client_id: clientId,
    lat: String(center.latitude),
    lon: String(center.longitude),
    range: `${Math.ceil(radiusKm)}km`,
    'datetime_utc.gte': sgTime(now),
    'datetime_utc.lte': sgTime(new Date(now.getTime() + DAYS_AHEAD * 86_400_000)),
    sort: 'datetime_utc.asc',
    per_page: '100',
  });
  const response = await fetch(`${API_URL}?${params}`);
  if (!response.ok) throw new Error(`SeatGeek responded with ${response.status}`);
  const body = (await response.json()) as { events?: SgEvent[] };

  const events = dropRepeatShowtimes((body.events ?? []).flatMap((sg) => eventFromSeatgeek(sg) ?? []));
  cache.set(key, { at: now.getTime(), events });
  return events;
}
