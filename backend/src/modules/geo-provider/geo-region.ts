import type { GeoPoint } from './geo-provider.port';

/**
 * Bounding box of historic Palestine (Mandate borders, with a small margin).
 * Place search keeps only results inside it, so a village name that also
 * exists elsewhere in the world does not return the wrong place. A box is
 * enough here: it only filters search suggestions, an editor still confirms
 * the place.
 */
export const PALESTINE_BOUNDS = { minLatitude: 29.4, maxLatitude: 33.4, minLongitude: 34.15, maxLongitude: 35.95 } as const;

export function isInPalestine(p: GeoPoint): boolean {
  return (
    p.latitude >= PALESTINE_BOUNDS.minLatitude &&
    p.latitude <= PALESTINE_BOUNDS.maxLatitude &&
    p.longitude >= PALESTINE_BOUNDS.minLongitude &&
    p.longitude <= PALESTINE_BOUNDS.maxLongitude
  );
}
