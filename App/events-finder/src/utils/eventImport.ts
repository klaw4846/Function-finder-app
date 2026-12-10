import { Price } from '../types';

// Reads event details out of an event page's HTML (Eventbrite, Posh, Partiful, and any site that
// publishes standard schema.org event data or link-preview tags). Nothing here talks to the network.

export type ImportedEvent = {
  title?: string;
  description?: string;
  imageUrl?: string;
  /** Exact start and end, when the page gives times. */
  start?: Date;
  end?: Date;
  /** The day, for pages that give a date but no time. Midnight in the phone's time zone. */
  day?: Date;
  venueName?: string;
  address?: string;
  /** null means free; left out when the page doesn't say. */
  price?: Price | null;
  /** The site's own name, like "Eventbrite". */
  siteName?: string;
};

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

const entities: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };

export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return entities[code.toLowerCase()] ?? match;
  });
}

/** Link-preview tags like og:title, keyed by their property or name. */
function readMetaTags(html: string): Map<string, string> {
  const tags = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const key = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const content = tag.match(/\bcontent\s*=\s*"([^"]*)"/i)?.[1] ?? tag.match(/\bcontent\s*=\s*'([^']*)'/i)?.[1];
    if (key && content !== undefined && !tags.has(key)) tags.set(key, decodeEntities(content).trim());
  }
  return tags;
}

/** Reads one JSON object starting at `start` (a "{"), counting braces outside of strings. */
function readJsonObject(source: string, start: number): unknown {
  let depth = 0;
  let inString = false;
  for (let i = start; i < source.length; i++) {
    const char = source[i];
    if (inString) {
      if (char === '\\') i++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) {
      try {
        return JSON.parse(source.slice(start, i + 1));
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/**
 * Every schema.org block on the page: standard <script type="application/ld+json"> tags, plus ones
 * embedded in Next.js page data (Posh puts its event data there).
 */
function readSchemaBlocks(html: string): unknown[] {
  const blocks: unknown[] = [];
  for (const [, body] of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      blocks.push(JSON.parse(body));
    } catch {
      // Ignore broken blocks; other sources may still work.
    }
  }
  // Next.js "flight" data: JavaScript strings pushed into self.__next_f. Unescape them, then look for schema.org objects.
  const flight = [...html.matchAll(/self\.__next_f\.push\(\[\d+,\s*("(?:[^"\\]|\\.)*")\]\)/g)]
    .map(([, literal]) => {
      try {
        return JSON.parse(literal) as string;
      } catch {
        return '';
      }
    })
    .join('');
  for (const match of flight.matchAll(/"@context"\s*:\s*"https?:\/\/schema\.org/g)) {
    const open = flight.lastIndexOf('{', match.index);
    if (open !== -1) blocks.push(readJsonObject(flight, open));
  }
  return blocks;
}

/** Finds the first schema.org object whose type ends in "Event" (Event, SocialEvent, MusicEvent…). */
function findSchemaEvent(blocks: unknown[]): Json | undefined {
  const queue = [...blocks];
  while (queue.length) {
    const item = queue.shift();
    if (Array.isArray(item)) queue.push(...item);
    else if (isObject(item)) {
      const types = ([] as unknown[]).concat(item['@type']);
      if (types.some((t) => typeof t === 'string' && /Event$/.test(t))) return item;
      if (item['@graph']) queue.push(item['@graph']);
    }
  }
  return undefined;
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A full date and time. Date-only values like "2026-11-14" don't count: they'd read as midnight UTC. */
function parseDate(value: unknown): Date | undefined {
  if (typeof value !== 'string' || DATE_ONLY.test(value.trim())) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function parseDay(value: unknown): Date | undefined {
  const match = typeof value === 'string' ? value.trim().match(DATE_ONLY) : null;
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : undefined;
}

/** Some sites (Eventbrite) give only dates in schema.org but exact times in their page data, like "startDate":{"utc":"…"}. */
function pageDataTime(html: string, key: 'startDate' | 'endDate'): Date | undefined {
  const utc = html.match(new RegExp(`"${key}"\\s*:\\s*\\{[^{}]*?"utc"\\s*:\\s*"([^"]+)"`))?.[1];
  return parseDate(utc);
}

function schemaImage(value: unknown): string | undefined {
  if (Array.isArray(value)) return schemaImage(value[0]);
  if (isObject(value)) return text(value.url) ?? text(value.contentUrl);
  return text(value);
}

function schemaAddress(value: unknown): string | undefined {
  if (!isObject(value)) return text(value);
  const street = text(value.streetAddress);
  const city = text(value.addressLocality);
  // Some sites already put the city in the street line.
  if (street && city && street.includes(city)) return street;
  const parts = [street, city, text(value.addressRegion)].filter(Boolean);
  return parts.length ? parts.join(', ') : undefined;
}

function schemaPrice(event: Json): Price | null | undefined {
  if (event.isAccessibleForFree === true || event.isAccessibleForFree === 'True') return null;
  const offers = ([] as unknown[]).concat(event.offers ?? []).filter(isObject);
  const amounts: number[] = [];
  let currency = 'USD';
  for (const offer of offers) {
    for (const key of ['price', 'lowPrice', 'highPrice']) {
      const amount = Number(offer[key]);
      if (offer[key] !== undefined && offer[key] !== '' && Number.isFinite(amount)) amounts.push(amount);
    }
    currency = text(offer.priceCurrency) ?? currency;
  }
  if (!amounts.length) return undefined;
  const max = Math.max(...amounts);
  return max === 0 ? null : { min: Math.min(...amounts), max, currency };
}

/** Partiful keeps its event in Next.js page data instead of schema.org. */
function readPartiful(html: string): ImportedEvent {
  const data = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!data) return {};
  try {
    const event = (JSON.parse(data) as { props?: { pageProps?: { event?: Json } } }).props?.pageProps?.event;
    if (!isObject(event)) return {};
    const maps = isObject(event.locationInfo) && isObject(event.locationInfo.mapsInfo) ? event.locationInfo.mapsInfo : {};
    const lines = Array.isArray(maps.addressLines) ? maps.addressLines.map(text).filter(Boolean) : [];
    return {
      title: text(event.title),
      description: text(event.description),
      start: parseDate(event.startDate),
      end: parseDate(event.endDate),
      venueName: text(maps.name),
      // The exact address is often hidden until you RSVP, leaving only the city.
      address: lines.length ? lines.join(', ') : text(maps.approximateLocation),
    };
  } catch {
    return {};
  }
}

/** Removes a trailing " | Partiful" or " - Eventbrite" that sites add to their titles. */
function cleanTitle(title: string | undefined, siteName: string | undefined) {
  if (!title || !siteName) return title;
  const escaped = siteName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return title.replace(new RegExp(`\\s*[|–-]\\s*${escaped}\\s*$`, 'i'), '').trim();
}

/** Everything the page says about its event. Fields the page doesn't have are left out. */
export function parseEventPage(html: string): ImportedEvent {
  const meta = readMetaTags(html);
  const schema = findSchemaEvent(readSchemaBlocks(html));
  const partiful = readPartiful(html);
  const siteName = meta.get('og:site_name');
  const location = schema && isObject(schema.location) ? schema.location : undefined;

  const result: ImportedEvent = {
    title: (schema && decodeEntitiesOrUndefined(text(schema.name))) ?? partiful.title ?? cleanTitle(meta.get('og:title'), siteName),
    description:
      (schema && decodeEntitiesOrUndefined(text(schema.description))) ?? partiful.description ?? meta.get('og:description'),
    imageUrl: (schema && schemaImage(schema.image)) ?? meta.get('og:image') ?? meta.get('twitter:image'),
    start: (schema && parseDate(schema.startDate)) ?? partiful.start ?? pageDataTime(html, 'startDate'),
    end: (schema && parseDate(schema.endDate)) ?? partiful.end ?? pageDataTime(html, 'endDate'),
    day: schema ? parseDay(schema.startDate) : undefined,
    venueName: (location && text(location.name)) ?? partiful.venueName,
    address: (location && schemaAddress(location.address)) ?? partiful.address,
    price: schema ? schemaPrice(schema) : undefined,
    siteName,
  };
  if (result.start) delete result.day;
  // Leave out empty fields so callers can tell "not on the page" apart from a value.
  for (const key of Object.keys(result) as (keyof ImportedEvent)[]) {
    if (result[key] === undefined || result[key] === '') delete result[key];
  }
  return result;
}

const decodeEntitiesOrUndefined = (value: string | undefined) => (value ? decodeEntities(value) : undefined);

/**
 * Finds the link in whatever was pasted, like a whole "Come to my party! https://…" message.
 * Accepts bare links without "https://". Returns null when there's no link.
 */
export function linkFromText(input: string): string | null {
  const full = input.match(/https?:\/\/\S+/i)?.[0];
  if (full) return full;
  const bare = input.trim();
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(bare) ? `https://${bare}` : null;
}
