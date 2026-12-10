import { Directory, File, Paths } from 'expo-file-system';
import { ImportedEvent, parseEventPage } from '../utils/eventImport';

export { linkFromText } from '../utils/eventImport';
import { PickedImage } from './eventService';

// "Import from a link": the phone opens the event page like a browser would, reads the event
// details the page publishes for link previews and search engines, and fills in the form.

// Some sites only send full pages to browsers they recognize.
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const TIMEOUT_MS = 15_000;

/** Flyer types the Supabase bucket accepts (see supabase/schema.sql). */
const UPLOADABLE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
};

export type ImportResult = ImportedEvent & {
  /** The page address after any redirects (e.g. from a short link). */
  link: string;
  /** The event's image saved on the phone, ready to upload like a picked photo. */
  flyer?: PickedImage;
};

async function downloadFlyer(url: string): Promise<PickedImage | undefined> {
  try {
    const folder = new Directory(Paths.cache, 'imported-flyers');
    folder.create({ idempotent: true, intermediates: true });
    const file = await File.downloadFileAsync(url, folder, { idempotent: true });
    const extension = file.uri.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
    const named = file.uri.split('/').pop() ?? '';
    // Image services like imgix often serve files without an extension; those are JPEGs or PNGs, which upload fine as JPEG.
    const fallback = named.includes('.') ? undefined : 'image/jpeg';
    const mimeType =
      file.type && Object.values(UPLOADABLE_TYPES).includes(file.type) ? file.type : (UPLOADABLE_TYPES[extension] ?? fallback);
    // Leave out images the bucket won't take (like GIFs); the rest of the import still works.
    return mimeType ? { uri: file.uri, mimeType } : undefined;
  } catch {
    return undefined;
  }
}

export async function importEventFromLink(link: string): Promise<ImportResult> {
  if (/instagram\.com|tiktok\.com|facebook\.com|fb\.me|x\.com|twitter\.com/i.test(link)) {
    throw new Error("Social media posts can't be read by other apps. Fill in the details yourself, and paste the link as the RSVP link.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(link, {
      headers: { 'User-Agent': BROWSER_USER_AGENT, Accept: 'text/html' },
      signal: controller.signal,
    });
  } catch {
    throw new Error("Couldn't open that link. Check it and your connection, then try again.");
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 403 || response.status === 429) {
    throw new Error("That site doesn't let apps read its pages (Resident Advisor is one). Fill in the details yourself.");
  }
  if (!response.ok) throw new Error(`Couldn't open that link (the site answered ${response.status}).`);

  const parsed = parseEventPage(await response.text());
  if (!parsed.title && !parsed.start && !parsed.day) {
    throw new Error("Couldn't find event details on that page. Fill them in yourself, or try the event's own page.");
  }
  const flyer = parsed.imageUrl ? await downloadFlyer(parsed.imageUrl) : undefined;
  return { ...parsed, link: response.url || link, flyer };
}
