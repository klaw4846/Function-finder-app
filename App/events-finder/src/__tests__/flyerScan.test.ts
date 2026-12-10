import { eventFromScan, FlyerScan } from '../data/flyerScanService';

const scan: FlyerScan = {
  isEventFlyer: true,
  title: 'Neon Basement Rave',
  description: 'DJ Sola all night. Wear white.',
  venueName: 'The Warehouse',
  address: '420 W 900 S, Salt Lake City, UT',
  date: '2026-11-21',
  startTime: '22:00',
  endTime: '02:00',
  isFree: false,
  priceMin: 15,
  priceMax: 25,
  ageRestriction: '21+',
  category: 'party',
};

describe('reading a flyer scan', () => {
  it('reads local times, and ends after midnight on the next day', () => {
    const event = eventFromScan(scan);
    expect(event.start).toEqual(new Date(2026, 10, 21, 22, 0));
    expect(event.end).toEqual(new Date(2026, 10, 22, 2, 0));
    expect(event).toMatchObject({
      title: 'Neon Basement Rave',
      price: { min: 15, max: 25, currency: 'USD' },
      ageRestriction: '21+',
      category: 'party',
    });
  });

  it('gives just the day when the flyer has no time', () => {
    const event = eventFromScan({ ...scan, startTime: null, endTime: null });
    expect(event.start).toBeUndefined();
    expect(event.day).toEqual(new Date(2026, 10, 21));
  });

  it('handles free events and missing details', () => {
    const event = eventFromScan({ ...scan, isFree: true, priceMin: null, priceMax: null, address: null, ageRestriction: null });
    expect(event.price).toBeNull();
    expect(event).not.toHaveProperty('address');
    expect(event).not.toHaveProperty('ageRestriction');
  });

  it('leaves the price unknown when the flyer does not say', () => {
    expect(eventFromScan({ ...scan, isFree: null, priceMin: null, priceMax: null })).not.toHaveProperty('price');
  });
});
