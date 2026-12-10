import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { Category } from '../types';
import { ImportedEvent } from '../utils/eventImport';
import { PickedImage } from './eventService';

// "Scan a flyer": sends a flyer or screenshot to the scan-flyer Supabase Edge Function
// (supabase/functions/scan-flyer), which reads it with Claude and returns the details.

/**
 * The scan button only shows once the scan-flyer function is deployed with an Anthropic key,
 * and EXPO_PUBLIC_FLYER_SCAN_ENABLED=true is set in .env.local.
 */
export const flyerScanEnabled = process.env.EXPO_PUBLIC_FLYER_SCAN_ENABLED === 'true';

/** Claude reads images up to about this size on the long side; bigger ones only cost more to send. */
const MAX_SIDE = 1568;

/** What the Edge Function returns. */
export type FlyerScan = {
  isEventFlyer: boolean;
  title: string | null;
  description: string | null;
  venueName: string | null;
  address: string | null;
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  isFree: boolean | null;
  priceMin: number | null;
  priceMax: number | null;
  ageRestriction: string | null;
  category: Category;
};

export type ScannedEvent = ImportedEvent & { category: Category; ageRestriction?: string };

/** "2026-11-14" + "21:30" → that time on the phone's local clock. */
function localTime(date: string, time: string): Date | undefined {
  const d = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const t = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!d || !t) return undefined;
  return new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
}

/** Turns the scan into form values. Times on a flyer are local, so they're read in the phone's time zone. */
export function eventFromScan(scan: FlyerScan): ScannedEvent {
  const start = scan.date && scan.startTime ? localTime(scan.date, scan.startTime) : undefined;
  let end = start && scan.date && scan.endTime ? localTime(scan.date, scan.endTime) : undefined;
  // "10 PM – 2 AM" ends the next day.
  if (start && end && end <= start) end = new Date(end.getTime() + 86_400_000);
  const day = !start && scan.date ? localTime(scan.date, '00:00') : undefined;

  let price: ImportedEvent['price'];
  if (scan.isFree) price = null;
  else if (scan.priceMin !== null || scan.priceMax !== null) {
    const min = scan.priceMin ?? scan.priceMax!;
    const max = Math.max(min, scan.priceMax ?? min);
    price = max === 0 ? null : { min, max, currency: 'USD' };
  }

  const result: ScannedEvent = {
    title: scan.title ?? undefined,
    description: scan.description ?? undefined,
    venueName: scan.venueName ?? undefined,
    address: scan.address ?? undefined,
    start,
    end,
    day,
    price,
    category: scan.category,
    ageRestriction: scan.ageRestriction ?? undefined,
  };
  for (const key of Object.keys(result) as (keyof ScannedEvent)[]) {
    if (result[key] === undefined) delete result[key];
  }
  return result;
}

const todayString = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

/** Reads a picked flyer image. `width` and `height` come from the image picker. */
export async function scanFlyer(image: PickedImage & { width?: number; height?: number }): Promise<ScannedEvent> {
  if (!supabase) throw new Error('Accounts are not set up.');

  // Shrink big photos and convert everything (including HEIC) to JPEG.
  const context = ImageManipulator.manipulate(image.uri);
  if (image.width && image.height && Math.max(image.width, image.height) > MAX_SIDE) {
    context.resize(image.width >= image.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const rendered = await context.renderAsync();
  const { base64 } = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!base64) throw new Error("Couldn't prepare that image. Try another one.");

  const { data, error } = await supabase.functions.invoke<FlyerScan & { error?: string }>('scan-flyer', {
    body: { image: base64, mediaType: 'image/jpeg', today: todayString() },
  });
  if (error) {
    // The function sends a readable message along with its error status.
    if (error instanceof FunctionsHttpError) {
      const details = (await error.context.json().catch(() => null)) as { error?: string } | null;
      if (details?.error) throw new Error(details.error);
    }
    throw new Error(
      error.name === 'FunctionsRelayError' || error.name === 'FunctionsFetchError'
        ? "Couldn't reach the flyer reader. Check your connection, and that the scan-flyer function is deployed."
        : "Couldn't read that flyer. Try again.",
    );
  }
  if (!data) throw new Error("Couldn't read that flyer. Try again.");
  if (!data.isEventFlyer) throw new Error("That doesn't look like an event flyer. Try a screenshot of the event post.");
  return eventFromScan(data);
}
