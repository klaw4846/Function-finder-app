import { mergeDuplicates } from '../data/mergeEvents';
import { categoryFor, eventFromSeatgeek, SgEvent } from '../data/seatgeekService';
import { Event } from '../types';

const game: SgEvent = {
  id: 42,
  title: 'BYU Cougars at Utah Utes',
  url: 'https://seatgeek.com/byu-at-utah-tickets/42',
  type: 'ncaa_football',
  datetime_utc: '2026-11-08T03:00:00',
  taxonomies: [{ name: 'sports' }, { name: 'ncaa_football' }],
  performers: [{ name: 'Utah Utes', image: null }, { name: 'BYU', image: 'https://img/byu.jpg', images: { huge: 'https://img/byu-huge.jpg' } }],
  venue: { name: 'Rice-Eccles Stadium', address: '451 S 1400 E', extended_address: 'Salt Lake City, UT 84112', location: { lat: 40.76, lon: -111.849 } },
  stats: { lowest_price: 38, highest_price: 410 },
};

describe('SeatGeek events', () => {
  it('converts a listing into an event, reading its time as UTC', () => {
    expect(eventFromSeatgeek(game)).toEqual({
      id: 'sg:42',
      source: 'seatgeek',
      title: 'BYU Cougars at Utah Utes',
      category: 'sports',
      description: '',
      venueName: 'Rice-Eccles Stadium',
      address: '451 S 1400 E, Salt Lake City, UT 84112',
      latitude: 40.76,
      longitude: -111.849,
      startTime: '2026-11-08T03:00:00.000Z',
      endTime: '2026-11-08T06:00:00.000Z',
      price: { min: 38, max: 410, currency: 'USD' },
      ticketUrl: 'https://seatgeek.com/byu-at-utah-tickets/42',
      imageUrl: 'https://img/byu-huge.jpg',
    });
  });

  it('skips listings whose time is still to be decided', () => {
    expect(eventFromSeatgeek({ ...game, time_tbd: true })).toBeNull();
  });

  it('leaves the price unknown when nothing is listed', () => {
    expect(eventFromSeatgeek({ ...game, stats: { lowest_price: null, highest_price: null } })?.price).toBeUndefined();
  });

  it('picks a category', () => {
    expect(categoryFor({ id: 1, title: 'Lauv', type: 'concert' })).toBe('music');
    expect(categoryFor({ id: 1, title: 'Nate Bargatze', type: 'comedy' })).toBe('arts');
    expect(categoryFor({ id: 1, title: 'Utah Jazz vs Lakers', type: 'nba' })).toBe('sports');
  });
});

describe('merging ticket sites', () => {
  const base = eventFromSeatgeek(game)!;
  const event = (overrides: Partial<Event>): Event => ({ ...base, ...overrides });

  it('keeps the first copy of a show and fills its gaps from the other site', () => {
    const tm = event({ id: 'tm:1', source: 'ticketmaster', venueName: 'Rice Eccles Stadium', price: undefined, imageUrl: undefined });
    const sg = event({ id: 'sg:42', startTime: '2026-11-08T03:15:00.000Z' });
    const merged = mergeDuplicates([[tm], [sg]]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ id: 'tm:1', price: sg.price, imageUrl: sg.imageUrl });
  });

  it('keeps different shows apart', () => {
    const tm = event({ id: 'tm:1', venueName: 'The Depot', latitude: 40.77, longitude: -111.9 });
    const laterSameVenue = event({ id: 'sg:1', venueName: 'Depot', latitude: 40.77, longitude: -111.9, startTime: '2026-11-09T03:00:00.000Z' });
    const sameTimeElsewhere = event({ id: 'sg:2', venueName: 'Kilby Court', latitude: 40.74, longitude: -111.91 });
    expect(mergeDuplicates([[tm], [laterSameVenue, sameTimeElsewhere]])).toHaveLength(3);
  });

  it("doesn't merge two shows from the same site", () => {
    const roomA = event({ id: 'tm:a', title: 'Show in room A' });
    const roomB = event({ id: 'tm:b', title: 'Show in room B' });
    expect(mergeDuplicates([[roomA, roomB]])).toHaveLength(2);
  });
});
