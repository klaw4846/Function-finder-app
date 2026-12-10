import { decodeEntities, linkFromText, parseEventPage } from '../utils/eventImport';

// Trimmed-down versions of the formats real event pages use.
const eventbritePage = `
<meta property="og:site_name" content="Eventbrite"/>
<meta property="og:title" content="Bingo Loco" />
<meta property="og:image" content="https://img.example/og.jpg"/>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","name":"Bingo Loco"}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"SocialEvent","name":"Bingo Loco",
  "description":"Bingo &amp; a rave","image":"https://img.example/event.jpg","startDate":"2026-11-14","endDate":"2026-11-14",
  "location":{"@type":"Place","name":"The Union Event Center","address":{"@type":"PostalAddress",
    "streetAddress":"235 North 500 West, Salt Lake City, UT 84116","addressLocality":"Salt Lake City","addressRegion":"UT"}},
  "offers":[{"@type":"AggregateOffer","lowPrice":"40.84","highPrice":"55","priceCurrency":"USD"}]}</script>
<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"event":{"startDate":{"timezone":"America/Denver","local":"2026-11-14T18:30:00","utc":"2026-11-15T01:30:00Z"},"endDate":{"utc":"2026-11-15T05:00:00Z"}}}}}</script>`;

const partifulPage = `
<meta property="og:site_name" content="Partiful"/>
<meta property="og:title" content="Rooftop Birthday | Partiful"/>
<meta property="og:description" content="Come through!"/>
<meta property="og:image" content="https://partiful.example/flyer?w=1000&amp;h=1000"/>
<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"event":{"title":"Rooftop Birthday",
  "startDate":"2026-11-21T04:00:00.000Z","endDate":"2026-11-21T08:00:00.000Z",
  "locationInfo":{"type":"structured","mapsInfo":{"approximateLocation":"Salt Lake City, UT","addressLines":[]}}}}}}</script>`;

const poshSchema = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'Event',
  name: 'Neon Night',
  startDate: '2026-11-20T22:00:00-07:00',
  endDate: '2026-11-21T02:00:00-07:00',
  location: { '@type': 'Place', name: 'Sky SLC', address: '149 W 200 S, Salt Lake City, UT' },
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
});
// Posh embeds its schema.org data as an escaped string inside Next.js "flight" scripts.
const poshPage = `
<meta property="og:site_name" content="Posh"/>
<meta property="og:title" content="Neon Night | Host | Fri, Nov 20, 2026 | Sky SLC"/>
<script>self.__next_f.push([1,${JSON.stringify(`3e:T744,${poshSchema}\n3f:["$","div"]`)}])</script>`;

describe('importing events from a link', () => {
  it('reads Eventbrite, taking exact times from page data when schema.org only has the date', () => {
    expect(parseEventPage(eventbritePage)).toEqual({
      title: 'Bingo Loco',
      description: 'Bingo & a rave',
      imageUrl: 'https://img.example/event.jpg',
      start: new Date('2026-11-15T01:30:00Z'),
      end: new Date('2026-11-15T05:00:00Z'),
      venueName: 'The Union Event Center',
      address: '235 North 500 West, Salt Lake City, UT 84116',
      price: { min: 40.84, max: 55, currency: 'USD' },
      siteName: 'Eventbrite',
    });
  });

  it('gives just the day when a page has a date but no time', () => {
    const dateOnly = eventbritePage.replace(/<script id="__NEXT_DATA__"[\s\S]*$/, '');
    const parsed = parseEventPage(dateOnly);
    expect(parsed.start).toBeUndefined();
    expect(parsed.day).toEqual(new Date(2026, 10, 14));
  });

  it('reads Partiful page data', () => {
    expect(parseEventPage(partifulPage)).toEqual({
      title: 'Rooftop Birthday',
      description: 'Come through!',
      imageUrl: 'https://partiful.example/flyer?w=1000&h=1000',
      start: new Date('2026-11-21T04:00:00.000Z'),
      end: new Date('2026-11-21T08:00:00.000Z'),
      address: 'Salt Lake City, UT',
      siteName: 'Partiful',
    });
  });

  it('finds schema.org data hidden in Next.js flight scripts (Posh)', () => {
    expect(parseEventPage(poshPage)).toMatchObject({
      title: 'Neon Night',
      start: new Date('2026-11-21T05:00:00Z'),
      venueName: 'Sky SLC',
      address: '149 W 200 S, Salt Lake City, UT',
      price: null,
    });
  });

  it('falls back to link-preview tags, trimming the site name from the title', () => {
    const page = '<meta property="og:site_name" content="Partiful"><meta property="og:title" content="Game Night | Partiful">';
    expect(parseEventPage(page)).toEqual({ title: 'Game Night', siteName: 'Partiful' });
  });

  it('decodes HTML entities', () => {
    expect(decodeEntities('Tom &amp; Jerry&#39;s &#x2014; &quot;live&quot;')).toBe(`Tom & Jerry's — "live"`);
  });

  it('finds the link in pasted text', () => {
    expect(linkFromText('Come to my party! https://partiful.com/e/abc123 see you')).toBe('https://partiful.com/e/abc123');
    expect(linkFromText('posh.vip/e/neon-night')).toBe('https://posh.vip/e/neon-night');
    expect(linkFromText('my house at 8')).toBeNull();
  });
});
