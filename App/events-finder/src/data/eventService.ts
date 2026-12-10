import { File } from 'expo-file-system';
import { supabase } from '../lib/supabase';
import { Category, Coords, Event, Price } from '../types';
import { blurLocation, distanceKm, offsetCoords } from '../utils/geo';
import { linksFromRow, PROFILE_COLUMNS, ProfileRow } from './profileService';
import { sampleEvents } from './sampleEvents';
import { mergeDuplicates } from './mergeEvents';
import { getSeatgeekEventsNear, seatgeekEnabled } from './seatgeekService';
import { getTicketmasterEventsNear, ticketmasterEnabled } from './ticketmasterService';

// This file is the only place the app gets event data from.
// Events come from: events people posted in the app (stored in Supabase), real events from
// Ticketmaster and SeatGeek (each when its key is set), and made-up sample events (only when
// neither ticket site is set up). To add another source, fetch it in getEventsNear() and convert
// it into Event objects. The screens don't need to change.

const eventsById = new Map<string, Event>();

// Screens showing events subscribe here so they reload after someone posts or deletes one.
const changeListeners = new Set<() => void>();

export function onEventsChanged(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

const notifyChanged = () => changeListeners.forEach((listener) => listener());

/** Small deterministic random number generator, so the same area always gets the same events. */
function seededRandom(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFor(center: Coords, index: number) {
  const lat = Math.round(center.latitude * 100);
  const lng = Math.round(center.longitude * 100);
  return lat * 73856093 + lng * 19349663 + index * 83492791;
}

function getSampleEventsNear(center: Coords, radiusKm: number, now: Date): Event[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const areaKey = `${center.latitude.toFixed(2)},${center.longitude.toFixed(2)}`;

  const events = sampleEvents.map((template, index) => {
    const random = seededRandom(seedFor(center, index));
    // sqrt() spreads the points evenly over the circle instead of clumping in the middle.
    const distance = 0.3 + Math.sqrt(random()) * (radiusKm - 0.3);
    const position = offsetCoords(center, distance, random() * 360);

    const start = new Date(today);
    start.setDate(today.getDate() + Math.floor(random() * 7));
    start.setMinutes(template.startHour * 60);
    if (start.getTime() + template.durationHours * 3_600_000 < now.getTime()) {
      start.setDate(start.getDate() + 7); // already over, so show next week's instead
    }
    const end = new Date(start.getTime() + template.durationHours * 3_600_000);

    const event: Event = {
      id: `${template.key}@${areaKey}`,
      source: 'sample',
      title: template.title,
      category: template.category,
      description: template.description,
      venueName: template.venueName,
      address: template.street,
      latitude: position.latitude,
      longitude: position.longitude,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      price: template.price,
      ageRestriction: template.ageRestriction,
      organizer: template.organizer,
    };
    eventsById.set(event.id, event);
    return event;
  });

  return events;
}

type EventRow = {
  id: string;
  host_id: string;
  title: string;
  category: Category;
  description: string;
  venue_name: string;
  address: string;
  latitude: number;
  longitude: number;
  start_time: string;
  end_time: string;
  price_min: number | null;
  price_max: number | null;
  age_restriction: string | null;
  ticket_url: string | null;
  image_url: string | null;
  address_private: boolean | null;
  host: Omit<ProfileRow, 'id'> | null;
};

const EVENT_COLUMNS = `*, host:profiles(${PROFILE_COLUMNS})`;

function eventFromRow(row: EventRow): Event {
  const event: Event = {
    id: row.id,
    source: 'posted',
    title: row.title,
    category: row.category,
    description: row.description,
    venueName: row.venue_name,
    address: row.address,
    latitude: row.latitude,
    longitude: row.longitude,
    startTime: new Date(row.start_time).toISOString(),
    endTime: new Date(row.end_time).toISOString(),
    price: row.price_max ? { min: row.price_min ?? 0, max: row.price_max, currency: 'USD' } : null,
    ageRestriction: row.age_restriction ?? undefined,
    ticketUrl: row.ticket_url ?? undefined,
    imageUrl: row.image_url ?? undefined,
    addressPrivate: row.address_private ?? false,
    organizer: row.host?.display_name ?? undefined,
    hostId: row.host_id,
    hostLinks: row.host ? linksFromRow(row.host) : undefined,
  };
  eventsById.set(event.id, event);
  return event;
}

async function getPostedEventsNear(center: Coords, radiusKm: number, now: Date): Promise<Event[]> {
  if (!supabase) return [];
  // Rough bounding box in the database, then the exact circle here.
  const latDelta = radiusKm / 111;
  const lngDelta = radiusKm / (111 * Math.max(Math.cos((center.latitude * Math.PI) / 180), 0.01));
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_COLUMNS)
    .gte('latitude', center.latitude - latDelta)
    .lte('latitude', center.latitude + latDelta)
    .gte('longitude', center.longitude - lngDelta)
    .lte('longitude', center.longitude + lngDelta)
    .gt('end_time', now.toISOString())
    .limit(200);
  if (error) throw error;
  return (data as EventRow[]).map(eventFromRow).filter((event) => distanceKm(center, event) <= radiusKm);
}

export type NearbyEvents = {
  events: Event[];
  /** True when posted events couldn't be loaded (e.g. offline); the other sources are still included. */
  postedFailed: boolean;
  /** True when a ticket site (Ticketmaster or SeatGeek) couldn't be reached. */
  ticketSitesFailed: boolean;
  /** True when made-up sample events are mixed in. */
  includesSamples: boolean;
};

export async function getEventsNear(center: Coords, radiusKm = 8, now = new Date()): Promise<NearbyEvents> {
  // Load the real sources at once; any one failing still shows the others.
  const [posted, ticketmaster, seatgeek] = await Promise.allSettled([
    getPostedEventsNear(center, radiusKm, now),
    getTicketmasterEventsNear(center, radiusKm, now),
    getSeatgeekEventsNear(center, radiusKm, now),
  ]);
  const value = (result: PromiseSettledResult<Event[]>) => (result.status === 'fulfilled' ? result.value : []);
  // Ticketmaster's copy of a show listed on both sites wins, with SeatGeek filling in its price.
  const ticketSites = mergeDuplicates([value(ticketmaster), value(seatgeek)]);
  const real = [...value(posted), ...ticketSites];
  real.forEach((event) => eventsById.set(event.id, event));

  const includesSamples = !ticketmasterEnabled && !seatgeekEnabled;
  const events = includesSamples ? [...real, ...getSampleEventsNear(center, radiusKm, now)] : real;
  return {
    events: events.sort((a, b) => a.startTime.localeCompare(b.startTime)),
    postedFailed: posted.status === 'rejected',
    ticketSitesFailed: ticketmaster.status === 'rejected' || seatgeek.status === 'rejected',
    includesSamples,
  };
}

/** Events the signed-in person has posted, soonest first, including ones that already ended. */
export async function getMyEvents(hostId: string): Promise<Event[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_COLUMNS)
    .eq('host_id', hostId)
    .order('start_time', { ascending: false });
  if (error) throw error;
  return (data as EventRow[]).map(eventFromRow);
}

export type NewEvent = {
  title: string;
  category: Category;
  description: string;
  venueName: string;
  address: string;
  coords: Coords;
  start: Date;
  end: Date;
  price: Price | null;
  ageRestriction?: string;
  ticketUrl?: string;
  flyer?: PickedImage;
  /** Hide the exact address. The map shows a nearby spot, and `areaName` (like "Sugar House, Salt Lake City") stands in for the address. */
  privateAddress?: { areaName: string };
};

/** An image chosen from the phone, before it's uploaded. */
export type PickedImage = {
  uri: string;
  mimeType: string;
};

const FLYER_BUCKET = 'event-flyers';

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
};

/** Uploads a flyer into the signed-in person's folder and returns its public link. */
async function uploadFlyer(image: PickedImage): Promise<string> {
  if (!supabase) throw new Error('Accounts are not set up.');
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user.id;
  if (!userId) throw new Error('Sign in to add a flyer.');

  const extension = extensions[image.mimeType] ?? 'jpg';
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const body = await new File(image.uri).arrayBuffer();
  const { error } = await supabase.storage.from(FLYER_BUCKET).upload(path, body, { contentType: image.mimeType });
  if (error) throw new Error(`Couldn't upload the flyer: ${error.message}`);
  return supabase.storage.from(FLYER_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Removes an uploaded flyer. Best effort: a leftover image doesn't affect anyone. */
async function removeFlyer(imageUrl: string | undefined) {
  if (!supabase || !imageUrl) return;
  const marker = `/${FLYER_BUCKET}/`;
  const index = imageUrl.indexOf(marker);
  if (index === -1) return;
  await supabase.storage.from(FLYER_BUCKET).remove([imageUrl.slice(index + marker.length)]);
}

export async function createEvent(input: NewEvent): Promise<Event> {
  if (!supabase) throw new Error('Accounts are not set up.');
  const imageUrl = input.flyer ? await uploadFlyer(input.flyer) : null;
  const isPrivate = Boolean(input.privateAddress);
  const shownAt = isPrivate ? blurLocation(input.coords) : input.coords;
  const { data, error } = await supabase
    .from('events')
    .insert({
      title: input.title,
      category: input.category,
      description: input.description,
      venue_name: input.venueName,
      address: input.privateAddress?.areaName ?? input.address,
      latitude: shownAt.latitude,
      longitude: shownAt.longitude,
      address_private: isPrivate,
      start_time: input.start.toISOString(),
      end_time: input.end.toISOString(),
      price_min: input.price?.min ?? null,
      price_max: input.price?.max ?? null,
      age_restriction: input.ageRestriction || null,
      ticket_url: input.ticketUrl || null,
      image_url: imageUrl,
    })
    .select(EVENT_COLUMNS)
    .single();
  if (error) {
    await removeFlyer(imageUrl ?? undefined).catch(() => {});
    throw error;
  }
  const event = eventFromRow(data as EventRow);

  if (isPrivate) {
    const { error: privateError } = await supabase.from('event_private_details').insert({
      event_id: event.id,
      address: input.address,
      latitude: input.coords.latitude,
      longitude: input.coords.longitude,
    });
    // Without its real address the event is useless to guests, so undo the post.
    if (privateError) {
      await deleteEvent(event.id).catch(() => {});
      throw privateError;
    }
  }

  notifyChanged();
  return event;
}

export type PrivateDetails = { address: string; latitude: number; longitude: number };

/** The real address of a private event, or null when you're not the host or one of their friends. */
export async function getPrivateDetails(eventId: string): Promise<PrivateDetails | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('event_private_details')
    .select('address, latitude, longitude')
    .eq('event_id', eventId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function deleteEvent(id: string): Promise<void> {
  if (!supabase) throw new Error('Accounts are not set up.');
  const { error } = await supabase.from('events').delete().eq('id', id);
  if (error) throw error;
  await removeFlyer(eventsById.get(id)?.imageUrl).catch(() => {});
  eventsById.delete(id);
  notifyChanged();
}

/** Looks up an event that was returned by an earlier getEventsNear() call. */
export function getEventById(id: string): Event | undefined {
  return eventsById.get(id);
}
