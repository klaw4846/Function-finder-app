import { blurLocation, distanceKm, PRIVATE_AREA_RADIUS_M, PRIVATE_SHIFT_KM } from '../utils/geo';

describe('private addresses', () => {
  const home = { latitude: 40.7225, longitude: -111.8562 };

  it('moves the shown spot a little, and the drawn area always covers the real one', () => {
    for (const [a, b] of [[0, 0], [1, 0.5], [0.5, 0.99], [0.999, 0.25]]) {
      let call = 0;
      const shown = blurLocation(home, () => (call++ === 0 ? a : b));
      const km = distanceKm(home, shown);
      expect(km).toBeGreaterThanOrEqual(PRIVATE_SHIFT_KM.min - 0.001);
      expect(km).toBeLessThanOrEqual(PRIVATE_SHIFT_KM.max + 0.001);
      expect(km * 1000).toBeLessThan(PRIVATE_AREA_RADIUS_M);
    }
  });
});
