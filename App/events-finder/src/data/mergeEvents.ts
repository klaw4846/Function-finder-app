import { Event } from '../types';
import { distanceKm } from '../utils/geo';

// Clean-up steps for events from ticket sites, which list shows separately
// and often list the same show on more than one site.

/** Keeps only the soonest show when the same event repeats at the same venue (events must be sorted by time). */
export function dropRepeatShowtimes(events: Event[]): Event[] {
  const seen = new Set<string>();
  return events.filter((event) => {
    const key = `${event.title}|${event.venueName}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const SAME_TIME_MS = 45 * 60_000;
const SAME_PLACE_KM = 0.3;

/** "The Depot" → "depot", so "Depot - Salt Lake City" on another site still matches by containing it. */
const simplifyVenue = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\bthe\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function sameVenue(a: Event, b: Event) {
  const nameA = simplifyVenue(a.venueName);
  const nameB = simplifyVenue(b.venueName);
  const namesMatch = nameA.length > 2 && nameB.length > 2 && (nameA.includes(nameB) || nameB.includes(nameA));
  return namesMatch || distanceKm(a, b) <= SAME_PLACE_KM;
}

/** Same venue at about the same time: one venue rarely runs two different events at once. */
export function isSameEvent(a: Event, b: Event) {
  return Math.abs(Date.parse(a.startTime) - Date.parse(b.startTime)) <= SAME_TIME_MS && sameVenue(a, b);
}

/**
 * Combines lists from several sites. When the same event appears more than once, the first list's
 * copy wins, filling in its missing price, poster or description from the duplicate.
 */
export function mergeDuplicates(lists: Event[][]): Event[] {
  const merged: Event[] = [];
  for (const list of lists) {
    // Only look for duplicates from earlier sites. Within one site, two shows at the same time
    // and venue are real (e.g. different rooms of the same club).
    const earlierCount = merged.length;
    for (const event of list) {
      const index = merged.slice(0, earlierCount).findIndex((existing) => isSameEvent(existing, event));
      if (index === -1) {
        merged.push(event);
        continue;
      }
      const existing = merged[index];
      merged[index] = {
        ...existing,
        price: existing.price === undefined ? event.price : existing.price,
        imageUrl: existing.imageUrl ?? event.imageUrl,
        description: existing.description || event.description,
      };
    }
  }
  return merged;
}
