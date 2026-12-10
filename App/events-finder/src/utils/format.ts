import { Price, Profile } from '../types';

const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "8:00 PM – 1:00 AM", with "(next day)" when the event ends after midnight. */
export function formatTimeRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const range = `${timeFormat.format(start)} – ${timeFormat.format(end)}`;
  return isSameDay(start, end) ? range : `${range} (next day)`;
}

/** "Today", "Tomorrow" or "Fri, Oct 30". */
export function formatDay(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (isSameDay(date, now)) return 'Today';
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (isSameDay(date, tomorrow)) return 'Tomorrow';
  return dateFormat.format(date);
}

function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

/** "Free", "$15", "$20 – $35", or "See tickets" when the price isn't known. */
export function formatPrice(price: Price | null | undefined): string {
  if (price === undefined) return 'See tickets';
  if (!price || price.max === 0) return 'Free';
  const min = price.min === 0 ? 'Free' : formatMoney(price.min, price.currency);
  if (price.min === price.max) return min;
  return `${min} – ${formatMoney(price.max, price.currency)}`;
}

/** Short label for a map pin: "Free", "$15", "$20+" when there's a range, or "Tickets" when unknown. */
export function formatPinPrice(price: Price | null | undefined): string {
  if (price === undefined) return 'Tickets';
  if (!price || price.max === 0) return 'Free';
  const min = formatMoney(price.min, price.currency);
  if (price.min === 0) return 'Free+';
  return price.min === price.max ? min : `${min}+`;
}

const weekdayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short' });

/** Parts of the calendar badge on an event card: "TODAY" or "FRI" on top, then the day number and month. */
export function formatDateBadge(iso: string, now = new Date()) {
  const date = new Date(iso);
  const isToday = isSameDay(date, now);
  return {
    isToday,
    label: isToday ? 'TODAY' : weekdayFormat.format(date).toUpperCase(),
    day: String(date.getDate()),
    month: monthFormat.format(date).toUpperCase(),
  };
}

/** True only when the event is known to be free. */
export const isFreeEvent = (price: Price | null | undefined) => price === null || price?.max === 0;

/** "You", "Sam", "Sam & Alex", or "Sam, Alex + 2" for a list of people going. */
export function goingSummary(people: Profile[], myId: string | undefined): string | null {
  if (people.length === 0) return null;
  // Put yourself first, then friends.
  const names = [...people]
    .sort((a, b) => Number(b.id === myId) - Number(a.id === myId))
    .map((p) => (p.id === myId ? 'You' : p.displayName || 'A friend'));
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names[0]}, ${names[1]} + ${names.length - 2}`;
}
