import { eventTimes, hasEnded, normalizeUrl, parsePrice } from '../utils/eventForm';
import { filledLinks, normalizeUsername, socialPlatforms } from '../utils/social';

describe('social links', () => {
  it('accepts usernames typed in different ways', () => {
    expect(normalizeUsername('  @party.host ')).toBe('party.host');
    expect(normalizeUsername('party_host')).toBe('party_host');
    expect(normalizeUsername('https://www.instagram.com/party.host/')).toBe('party.host');
    expect(normalizeUsername('instagram.com/party.host?igsh=abc')).toBe('party.host');
    expect(normalizeUsername('https://www.tiktok.com/@partyhost')).toBe('partyhost');
    expect(normalizeUsername('https://www.snapchat.com/add/partyhost')).toBe('partyhost');
  });

  it('rejects things that are not usernames', () => {
    expect(normalizeUsername('')).toBe('');
    expect(normalizeUsername('two words')).toBe('');
    expect(normalizeUsername('@')).toBe('');
  });

  it('builds profile links', () => {
    expect(socialPlatforms.tiktok.profileUrl('partyhost')).toBe('https://www.tiktok.com/@partyhost');
    expect(socialPlatforms.x.profileUrl('partyhost')).toBe('https://x.com/partyhost');
  });

  it('lists only filled-in links, in a fixed order', () => {
    expect(filledLinks({ x: 'b', instagram: 'a', tiktok: '' })).toEqual([
      { platform: 'instagram', username: 'a' },
      { platform: 'x', username: 'b' },
    ]);
    expect(filledLinks(undefined)).toEqual([]);
  });
});

describe('event form', () => {
  const day = new Date(2026, 9, 31);
  const at = (hours: number, minutes = 0) => new Date(2000, 0, 1, hours, minutes);

  it('puts the start and end times on the picked day', () => {
    const { start, end } = eventTimes(day, at(19, 30), at(23));
    expect(start).toEqual(new Date(2026, 9, 31, 19, 30));
    expect(end).toEqual(new Date(2026, 9, 31, 23, 0));
  });

  it('treats an end time before the start as the next day', () => {
    const { end } = eventTimes(day, at(22), at(2));
    expect(end).toEqual(new Date(2026, 10, 1, 2, 0));
  });

  it('checks whether an event has ended', () => {
    const now = new Date(2026, 9, 31, 12);
    expect(hasEnded(new Date(2026, 9, 31, 11), now)).toBe(true);
    expect(hasEnded(new Date(2026, 9, 31, 13), now)).toBe(false);
  });

  it('reads prices', () => {
    expect(parsePrice('15', '')).toEqual({ price: { min: 15, max: 15, currency: 'USD' } });
    expect(parsePrice('$10', '25.50')).toEqual({ price: { min: 10, max: 25.5, currency: 'USD' } });
    expect(parsePrice('0', '')).toEqual({ price: null });
    expect(parsePrice('', '')).toHaveProperty('error');
    expect(parsePrice('20', '10')).toHaveProperty('error');
    expect(parsePrice('ten', '')).toHaveProperty('error');
  });

  it('cleans up ticket links', () => {
    expect(normalizeUrl('example.com/tickets')).toBe('https://example.com/tickets');
    expect(normalizeUrl('http://tix.example.org')).toBe('http://tix.example.org');
    expect(normalizeUrl('')).toBeNull();
    expect(normalizeUrl('not a link')).toBeNull();
  });
});
