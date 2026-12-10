import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { Coords } from '../types';

export type LocationStatus = 'loading' | 'granted' | 'denied' | 'error';

type LocationResult = { status: Exclude<LocationStatus, 'loading'>; coords: Coords | null };

async function readLocation(): Promise<LocationResult> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return { status: 'denied', coords: null };
    // The last known position comes back instantly; the current one can take a few seconds.
    const position =
      (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return {
      status: 'granted',
      coords: { latitude: position.coords.latitude, longitude: position.coords.longitude },
    };
  } catch {
    return { status: 'error', coords: null };
  }
}

/** Asks for location permission and returns the device's position. */
export function useUserLocation() {
  const [status, setStatus] = useState<LocationStatus>('loading');
  const [coords, setCoords] = useState<Coords | null>(null);

  const apply = useCallback((result: LocationResult) => {
    setStatus(result.status);
    if (result.coords) setCoords(result.coords);
    return result.coords;
  }, []);

  /** Looks up the location again, e.g. when the user taps "use my location". */
  const locate = useCallback(async () => {
    setStatus('loading');
    return apply(await readLocation());
  }, [apply]);

  useEffect(() => {
    let active = true;
    readLocation().then((result) => active && apply(result));
    return () => {
      active = false;
    };
  }, [apply]);

  return { status, coords, locate };
}
