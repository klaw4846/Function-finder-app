import { getEventById, getEventsNear } from '../data/eventService';
import { formatDateBadge, formatDay, formatPinPrice, formatPrice, formatTimeRange, goingSummary } from '../utils/format';
import { distanceKm, formatDistance, offsetCoords } from '../utils/geo';

// Intl may put a narrow no-break space before AM/PM; normalize it for comparisons.
const plain = (s: string) => s.replace(/\s/g, ' ');

describe('geo', () => {
  it('measures distance between two cities', () => {
    const nyc = { latitude: 40.7128, longitude: -74.006 };
    const la = { latitude: 34.0522, longitude: -118.2437 };
    expect(distanceKm(nyc, la)).toBeGreaterThan(3925);
    expect(distanceKm(nyc, la)).toBeLessThan(3945);
  });

  it('offsets a point by the requested distance', () => {
    const origin = { latitude: 41.88, longitude: -87.63 };
    for (const bearing of [0, 90, 200, 315]) {
      expect(distanceKm(origin, offsetCoords(origin, 5, bearing))).toBeCloseTo(5, 1);
    }
  });

  it('formats distance in miles', () => {
    expect(formatDistance(1.609344)).toBe('1.0 mi');
    expect(formatDistance(32.2)).toBe('20 mi');
  });
});

describe('format', () => {
  it('formats a same-day time range', () => {
    const start = new Date(2026, 9, 30, 19, 30).toISOString();
    const end = new Date(2026, 9, 30, 22, 0).toISOString();
    expect(plain(formatTimeRange(start, end))).toBe('7:30 PM – 10:00 PM');
  });

  it('marks events that end after midnight', () => {
    const start = new Date(2026, 9, 30, 21, 0).toISOString();
    const end = new Date(2026, 9, 31, 2, 0).toISOString();
    expect(plain(formatTimeRange(start, end))).toBe('9:00 PM – 2:00 AM (next day)');
  });

  it('says Today / Tomorrow / a date', () => {
    const now = new Date(2026, 9, 28, 12, 0);
    expect(formatDay(new Date(2026, 9, 28, 20).toISOString(), now)).toBe('Today');
    expect(formatDay(new Date(2026, 9, 29, 20).toISOString(), now)).toBe('Tomorrow');
    expect(formatDay(new Date(2026, 9, 30, 20).toISOString(), now)).toBe('Fri, Oct 30');
  });

  it('builds the calendar badge', () => {
    const now = new Date(2026, 9, 28, 12, 0);
    expect(formatDateBadge(new Date(2026, 9, 28, 20).toISOString(), now)).toEqual({
      isToday: true,
      label: 'TODAY',
      day: '28',
      month: 'OCT',
    });
    expect(formatDateBadge(new Date(2026, 9, 30, 20).toISOString(), now).label).toBe('FRI');
  });

  it("summarizes who's going, with you first", () => {
    const person = (id: string, displayName: string) => ({ id, displayName, links: {} });
    expect(goingSummary([], 'me')).toBeNull();
    expect(goingSummary([person('a', 'Sam')], 'me')).toBe('Sam');
    expect(goingSummary([person('a', 'Sam'), person('me', 'Kim')], 'me')).toBe('You & Sam');
    expect(goingSummary([person('a', 'Sam'), person('b', 'Alex'), person('c', ''), person('d', 'Jo')], 'me')).toBe(
      'Sam, Alex + 2',
    );
  });

  it('shortens prices for map pins', () => {
    expect(formatPinPrice(null)).toBe('Free');
    expect(formatPinPrice({ min: 15, max: 15, currency: 'USD' })).toBe('$15');
    expect(formatPinPrice({ min: 20, max: 35, currency: 'USD' })).toBe('$20+');
    expect(formatPinPrice({ min: 0, max: 10, currency: 'USD' })).toBe('Free+');
  });

  it('formats prices', () => {
    expect(formatPrice(null)).toBe('Free');
    expect(formatPrice({ min: 0, max: 0, currency: 'USD' })).toBe('Free');
    expect(formatPrice({ min: 15, max: 15, currency: 'USD' })).toBe('$15');
    expect(formatPrice({ min: 20, max: 35, currency: 'USD' })).toBe('$20 – $35');
    expect(formatPrice({ min: 0, max: 20, currency: 'USD' })).toBe('Free – $20');
    expect(formatPrice({ min: 7.5, max: 7.5, currency: 'USD' })).toBe('$7.50');
  });
});

describe('eventService', () => {
  const center = { latitude: 41.88, longitude: -87.63 };
  const now = new Date(2026, 9, 28, 12, 0);

  it('places every event within the radius and in the future', async () => {
    const { events } = await getEventsNear(center, 8, now);
    expect(events.length).toBeGreaterThan(10);
    for (const event of events) {
      expect(distanceKm(center, event)).toBeLessThanOrEqual(8.01);
      expect(new Date(event.endTime).getTime()).toBeGreaterThan(now.getTime());
      expect(new Date(event.endTime).getTime()).toBeGreaterThan(new Date(event.startTime).getTime());
    }
  });

  it('returns the same events for the same area and sorts them by start time', async () => {
    const { events: first } = await getEventsNear(center, 8, now);
    const { events: second } = await getEventsNear(center, 8, now);
    expect(second).toEqual(first);
    const starts = first.map((e) => e.startTime);
    expect(starts).toEqual([...starts].sort());
    expect(getEventById(first[0].id)).toEqual(first[0]);
  });
});
