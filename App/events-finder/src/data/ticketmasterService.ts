import * as Location from 'expo-location';
import { Category, Coords, Event } from '../types';
import { distanceKm } from '../utils/geo';
import { dropRepeatShowtimes } from './mergeEvents';

// Real events from the Ticketmaster Discovery API (https://developer.ticketmaster.com).
// The key comes from .env.local. Without one, the app falls back to sample events.
// Note: like every EXPO_PUBLIC_ value, the key ends up inside the app. That's fine for testing;
// before publishing the app, move these requests behind a server (e.g. a Supabase Edge Function).
const apiKey = process.env.EXPO_PUBLIC_TICKETMASTER_API_KEY;

export const ticketmasterEnabled = Boolean(apiKey);

const API_URL = 'https://app.ticketmaster.com/discovery/v2/events.json';
const DAYS_AHEAD = 14;
const DEFAULT_LENGTH_HOURS = 3;
const CACHE_MS = 10 * 60_000;

// Only the parts of Ticketmaster's response that the app uses.
type TmName = { name?: string };
type TmImage = { url: string; ratio?: string; width: number; height: number; fallback?: boolean };
type TmVenue = {
  name?: string;
  address?: { line1?: string };
  city?: TmName;
  state?: { stateCode?: string; name?: string };
  location?: { latitude?: string; longitude?: string };
};
export type TmEvent = {
  id: string;
  name: string;
  url?: string;
  info?: string;
  pleaseNote?: string;
  description?: string;
  images?: TmImage[];
  dates?: { start?: { dateTime?: string }; end?: { dateTime?: string } };
  classifications?: { segment?: TmName; genre?: TmName; subGenre?: TmName }[];
  priceRanges?: { min?: number; max?: number; currency?: string }[];
  promoter?: TmName;
  _embedded?: { venues?: TmVenue[] };
};

/** Picks the closest of the app's categories from Ticketmaster's segment and genres. */
export function categoryFor(event: TmEvent): Category {
  const c = event.classifications?.[0];
  const names = [c?.genre?.name, c?.subGenre?.name, event.name].filter(Boolean).join(' ');
  if (/party|nightlife|club night|rave/i.test(names)) return 'party';
  if (/food|drink|wine|beer|culinary|tasting/i.test(names)) return 'food';
  switch (c?.segment?.name) {
    case 'Music':
      return 'music';
    case 'Sports':
      return 'sports';
    case 'Arts & Theatre':
    case 'Film':
      return 'arts';
    default:
      return 'other';
  }
}

/** The best poster: a large, wide image that isn't Ticketmaster's generic placeholder. */
function pickImage(images: TmImage[] = []): string | undefined {
  const usable = images.filter((image) => !image.fallback && image.width <= 1400);
  const ranked = (usable.length ? usable : images).sort((a, b) => b.width - a.width);
  return (ranked.find((image) => image.ratio === '3_2') ?? ranked.find((image) => image.ratio === '16_9') ?? ranked[0])?.url;
}

/** Converts one Ticketmaster event. Returns null when it's missing a time or location. */
export function eventFromTicketmaster(tm: TmEvent): Event | null {
  const venue = tm._embedded?.venues?.[0];
  const latitude = Number(venue?.location?.latitude);
  const longitude = Number(venue?.location?.longitude);
  const start = tm.dates?.start?.dateTime;
  if (!start || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  const end = tm.dates?.end?.dateTime ?? new Date(Date.parse(start) + DEFAULT_LENGTH_HOURS * 3_600_000).toISOString();
  const range = tm.priceRanges?.[0];
  const city = [venue?.city?.name, venue?.state?.stateCode ?? venue?.state?.name].filter(Boolean).join(', ');

  return {
    id: `tm:${tm.id}`,
    source: 'ticketmaster',
    title: tm.name,
    category: categoryFor(tm),
    description: tm.info ?? tm.description ?? tm.pleaseNote ?? '',
    venueName: venue?.name ?? 'Venue',
    address: [venue?.address?.line1, city].filter(Boolean).join(', '),
    latitude,
    longitude,
    startTime: new Date(start).toISOString(),
    endTime: new Date(end).toISOString(),
    // Many listings don't include prices; undefined shows as "See tickets".
    price:
      range && range.max !== undefined
        ? { min: range.min ?? range.max, max: range.max, currency: range.currency ?? 'USD' }
        : undefined,
    organizer: tm.promoter?.name,
    ticketUrl: tm.url,
    imageUrl: pickImage(tm.images),
  };
}

type Geocoder = (address: string) => Promise<Coords | null>;

// Looked-up venue locations, kept while the app is open. null means the lookup found nothing.
const venueLocations = new Map<string, Coords | null>();
// A looked-up address farther than this from Ticketmaster's spot is probably a wrong match.
const MAX_CORRECTION_KM = 15;

/**
 * Ticketmaster sometimes gives several different venues the exact same rough location
 * (around the middle of their zip code), which would stack their pins on one spot.
 * For those venues, look up the street address instead.
 */
export async function fixSharedLocations(events: Event[], geocode: Geocoder): Promise<Event[]> {
  const venuesAtSpot = new Map<string, Set<string>>();
  for (const event of events) {
    const spot = `${event.latitude},${event.longitude}`;
    venuesAtSpot.set(spot, (venuesAtSpot.get(spot) ?? new Set()).add(event.venueName));
  }

  const corrected = new Map<string, Coords>();
  for (const event of events) {
    const venueKey = `${event.venueName}|${event.address}`;
    const shared = (venuesAtSpot.get(`${event.latitude},${event.longitude}`)?.size ?? 0) > 1;
    if (!shared || !event.address || corrected.has(venueKey)) continue;
    if (!venueLocations.has(venueKey)) {
      venueLocations.set(venueKey, await geocode(event.address).catch(() => null));
    }
    const found = venueLocations.get(venueKey);
    if (found && distanceKm(event, found) <= MAX_CORRECTION_KM) corrected.set(venueKey, found);
  }

  return events.map((event) => {
    const found = corrected.get(`${event.venueName}|${event.address}`);
    return found ? { ...event, latitude: found.latitude, longitude: found.longitude } : event;
  });
}

const geocodeWithPhone: Geocoder = async (address) => {
  const [match] = await Location.geocodeAsync(address);
  return match ? { latitude: match.latitude, longitude: match.longitude } : null;
};

/** Ticketmaster wants times without milliseconds, like 2026-11-07T18:00:00Z. */
const tmTime = (date: Date) => date.toISOString().replace(/\.\d{3}Z$/, 'Z');

const cache = new Map<string, { at: number; events: Event[] }>();

export async function getTicketmasterEventsNear(center: Coords, radiusKm: number, now: Date): Promise<Event[]> {
  if (!apiKey) return [];
  const key = `${center.latitude.toFixed(3)},${center.longitude.toFixed(3)},${radiusKm}`;
  const cached = cache.get(key);
  if (cached && now.getTime() - cached.at < CACHE_MS) return cached.events;

  const params = new URLSearchParams({
    apikey: apiKey,
    latlong: `${center.latitude},${center.longitude}`,
    radius: String(Math.ceil(radiusKm)),
    unit: 'km',
    startDateTime: tmTime(now),
    endDateTime: tmTime(new Date(now.getTime() + DAYS_AHEAD * 86_400_000)),
    sort: 'date,asc',
    size: '100',
  });
  const response = await fetch(`${API_URL}?${params}`);
  if (!response.ok) throw new Error(`Ticketmaster responded with ${response.status}`);
  const body = (await response.json()) as { _embedded?: { events?: TmEvent[] } };

  const converted = (body._embedded?.events ?? []).flatMap((tm) => eventFromTicketmaster(tm) ?? []);
  const events = await fixSharedLocations(dropRepeatShowtimes(converted), geocodeWithPhone);
  cache.set(key, { at: now.getTime(), events });
  return events;
}
