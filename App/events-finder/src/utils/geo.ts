import { Coords } from '../types';

const EARTH_RADIUS_KM = 6371;
const KM_PER_MILE = 1.609344;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Straight-line distance between two points, in kilometers (haversine formula). */
export function distanceKm(a: Coords, b: Coords): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Returns the point `km` away from `origin` in the direction `bearingDegrees` (0 = north). */
export function offsetCoords(origin: Coords, km: number, bearingDegrees: number): Coords {
  const bearing = toRadians(bearingDegrees);
  const latitude = origin.latitude + ((km * Math.cos(bearing)) / EARTH_RADIUS_KM) * (180 / Math.PI);
  const longitude =
    origin.longitude +
    ((km * Math.sin(bearing)) / (EARTH_RADIUS_KM * Math.cos(toRadians(origin.latitude)))) * (180 / Math.PI);
  return { latitude, longitude };
}

/** "0.4 mi" / "12 mi" */
export function formatDistance(km: number): string {
  const miles = km / KM_PER_MILE;
  return miles < 10 ? `${miles.toFixed(1)} mi` : `${Math.round(miles)} mi`;
}

/** Private events are shown up to this far from their real spot. */
export const PRIVATE_SHIFT_KM = { min: 0.15, max: 0.4 };
/** The circle drawn around a private event's shown spot; always contains the real one. */
export const PRIVATE_AREA_RADIUS_M = 500;

/** A spot near `coords`, so the map shows the general area of a private address without giving it away. */
export function blurLocation(coords: Coords, random: () => number = Math.random): Coords {
  const km = PRIVATE_SHIFT_KM.min + random() * (PRIVATE_SHIFT_KM.max - PRIVATE_SHIFT_KM.min);
  return offsetCoords(coords, km, random() * 360);
}
