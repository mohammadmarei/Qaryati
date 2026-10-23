/**
 * The port: what Qaryati needs from an external geo service, in our own terms.
 *
 * Only this module talks to the outside service (architecture rule 7). Other
 * modules use `GeoService`, which depends on this interface, never on a
 * concrete provider, so the provider can be replaced without touching them.
 */
export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface GeoPlace extends GeoPoint {
  /** Name in the requested language when the provider has it. */
  name: string;
  /** Country, region and district, from largest to smallest, when known. */
  country: string | null;
  countryCode: string | null;
  region: string | null;
  district: string | null;
  /** Elevation in metres, when the provider includes it. */
  elevationM: number | null;
  /** Kind of place from the provider, e.g. `PPL` (populated place). */
  featureCode: string | null;
  /** Provider's own id for the place. */
  providerId: string;
}

export interface PlaceSearch {
  query: string;
  /** `ar` or `en`: language of the returned names. */
  language: 'ar' | 'en';
  limit: number;
  /** Optional ISO 3166-1 alpha-2 filter, e.g. `PS`. */
  countryCode?: string;
}

export interface GeoProvider {
  /** Short name shown in responses and logs, e.g. `open-meteo`. */
  readonly name: string;

  searchPlaces(search: PlaceSearch): Promise<GeoPlace[]>;

  /** Elevation in metres for each point, in the same order; `null` where unknown. */
  elevations(points: GeoPoint[]): Promise<(number | null)[]>;
}

/** Injection token for the configured provider (with cache and resilience around it). */
export const GEO_PROVIDER = Symbol('GEO_PROVIDER');
