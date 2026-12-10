import { Price } from '../types';

/**
 * Combines the picked day with the picked start and end times.
 * An end time at or before the start time means the event runs past midnight.
 */
export function eventTimes(day: Date, startTime: Date, endTime: Date): { start: Date; end: Date } {
  const start = new Date(day);
  start.setHours(startTime.getHours(), startTime.getMinutes(), 0, 0);
  const end = new Date(day);
  end.setHours(endTime.getHours(), endTime.getMinutes(), 0, 0);
  if (end <= start) end.setDate(end.getDate() + 1);
  return { start, end };
}

export const hasEnded = (end: Date, now = new Date()) => end.getTime() <= now.getTime();

/** Reads an amount like "15", "$15" or "12.50". Returns null if it isn't a valid amount. */
function parseAmount(text: string): number | null {
  const cleaned = text.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Number(cleaned);
}

/**
 * Turns the price fields into a Price. Leaving "to" empty means a single price.
 * Returns an error message instead when the fields don't make sense.
 */
export function parsePrice(fromText: string, toText: string): { price: Price | null } | { error: string } {
  const min = parseAmount(fromText);
  if (min === null) return { error: 'Enter a ticket price, like 15 or 12.50.' };
  const max = toText.trim() ? parseAmount(toText) : min;
  if (max === null) return { error: 'Enter the highest price as a number, or leave it empty.' };
  if (max < min) return { error: "The highest price can't be lower than the lowest price." };
  if (max === 0) return { price: null };
  return { price: { min, max, currency: 'USD' } };
}

/** Accepts links with or without "https://". Returns null for anything that isn't a web link. */
export function normalizeUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return /^https?:\/\/[^\s/]+\.[^\s/]{2,}(\/\S*)?$/i.test(withScheme) ? withScheme : null;
}
