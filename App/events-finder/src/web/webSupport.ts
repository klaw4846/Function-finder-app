import { Platform } from 'react-native';
import { Coords } from '../types';

/**
 * In a web browser the tab bar floats across the top of the page, so each tab screen
 * pushes its content down by this much. On phones the tab bar is at the bottom, so it's 0.
 */
export const WEB_TAB_BAR_SPACE = Platform.OS === 'web' ? 64 : 0;

/**
 * Turns a city name or zip code into coordinates in a web browser, where the phone's
 * built-in lookup (expo-location's geocodeAsync) isn't available.
 * Uses OpenStreetMap's free Nominatim service. Returns null when nothing matches.
 */
export async function geocodeOnWeb(query: string): Promise<Coords | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Search failed (${response.status})`);
  const [match] = (await response.json()) as { lat: string; lon: string }[];
  return match ? { latitude: Number(match.lat), longitude: Number(match.lon) } : null;
}
