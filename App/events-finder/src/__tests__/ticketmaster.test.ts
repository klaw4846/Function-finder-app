import { dropRepeatShowtimes } from '../data/mergeEvents';
import { categoryFor, eventFromTicketmaster, fixSharedLocations, TmEvent } from '../data/ticketmasterService';
import { Event } from '../types';

const concert: TmEvent = {
  id: 'abc123',
  name: 'Neon Nights Tour',
  url: 'https://www.ticketmaster.com/event/abc123',
  info: 'All ages welcome.',
  images: [
    { url: 'https://img/fallback.jpg', ratio: '16_9', width: 2048, height: 1152, fallback: true },
    { url: 'https://img/small.jpg', ratio: '3_2', width: 305, height: 203 },
    { url: 'https://img/large.jpg', ratio: '3_2', width: 1024, height: 683 },
    { url: 'https://img/huge.jpg', ratio: '16_9', width: 2048, height: 1152 },
  ],
  dates: { start: { dateTime: '2026-11-08T03:00:00Z' } },
  classifications: [{ segment: { name: 'Music' }, genre: { name: 'Pop' } }],
  priceRanges: [{ min: 45, max: 120, currency: 'USD' }],
  _embedded: {
    venues: [
      {
        name: 'Delta Center',
        address: { line1: '301 S Temple' },
        city: { name: 'Salt Lake City' },
        state: { stateCode: 'UT' },
        location: { latitude: '40.768', longitude: '-111.901' },
      },
    ],
  },
};

describe('Ticketmaster events', () => {
  it('converts a listing into an event', () => {
    expect(eventFromTicketmaster(concert)).toEqual({
      id: 'tm:abc123',
      source: 'ticketmaster',
      title: 'Neon Nights Tour',
      category: 'music',
      description: 'All ages welcome.',
      venueName: 'Delta Center',
      address: '301 S Temple, Salt Lake City, UT',
      latitude: 40.768,
      longitude: -111.901,
      startTime: '2026-11-08T03:00:00.000Z',
      endTime: '2026-11-08T06:00:00.000Z',
      price: { min: 45, max: 120, currency: 'USD' },
      organizer: undefined,
      ticketUrl: 'https://www.ticketmaster.com/event/abc123',
      imageUrl: 'https://img/large.jpg',
    });
  });

  it('leaves the price unknown when Ticketmaster has none', () => {
    expect(eventFromTicketmaster({ ...concert, priceRanges: undefined })?.price).toBeUndefined();
  });

  it('skips listings without a time or location', () => {
    expect(eventFromTicketmaster({ ...concert, dates: {} })).toBeNull();
    expect(eventFromTicketmaster({ ...concert, _embedded: { venues: [{ name: 'Somewhere' }] } })).toBeNull();
  });

  it('picks a category', () => {
    const withClass = (segment: string, genre = '', name = 'Event') =>
      categoryFor({ id: '1', name, classifications: [{ segment: { name: segment }, genre: { name: genre } }] });
    expect(withClass('Sports', 'Basketball')).toBe('sports');
    expect(withClass('Arts & Theatre', 'Comedy')).toBe('arts');
    expect(withClass('Miscellaneous', 'Food & Drink')).toBe('food');
    expect(withClass('Music', 'Dance/Electronic', 'Saturday Club Night')).toBe('party');
    expect(withClass('Undefined')).toBe('other');
  });

  const base = eventFromTicketmaster(concert)!;
  const at = (overrides: Partial<Event>): Event => ({ ...base, ...overrides });

  it('keeps only the soonest show of a repeated event', () => {
    const first = at({ id: 'tm:1', startTime: '2026-11-07T18:00:00.000Z' });
    const second = at({ id: 'tm:2', startTime: '2026-11-07T22:00:00.000Z' });
    const other = at({ id: 'tm:3', title: 'Something else' });
    expect(dropRepeatShowtimes([first, second, other]).map((e) => e.id)).toEqual(['tm:1', 'tm:3']);
  });

  it('looks up venues that share a rough location, and leaves the rest alone', async () => {
    const spot = { latitude: 40.7566, longitude: -111.8992 };
    const events = [
      at({ id: 'tm:a', venueName: 'Hall A', address: '1 Main St', ...spot }),
      at({ id: 'tm:b', venueName: 'Club B', address: '2 State St', ...spot }),
      at({ id: 'tm:c', venueName: 'Arena C', address: '3 Elm St', latitude: 40.77, longitude: -111.85 }),
    ];
    const lookups: string[] = [];
    const geocode = async (address: string) => {
      lookups.push(address);
      return address === '1 Main St' ? { latitude: 40.761, longitude: -111.89 } : null;
    };
    const fixed = await fixSharedLocations(events, geocode);
    expect(lookups).toEqual(['1 Main St', '2 State St']);
    expect(fixed[0]).toMatchObject({ latitude: 40.761, longitude: -111.89 });
    expect(fixed[1]).toMatchObject(spot); // nothing found, so it keeps Ticketmaster's spot
    expect(fixed[2]).toMatchObject({ latitude: 40.77, longitude: -111.85 });
  });
});
