import type { GeoPlace, GeoPoint, GeoProvider, PlaceSearch } from '../geo-provider.port';
import { getJson, type FetchFn, type RetryPolicy, type Sleep } from '../resilience/http-json-client';

export interface OpenMeteoOptions extends RetryPolicy {
  geocodingUrl: string;
  elevationUrl: string;
  apiKey?: string;
}

/** Shapes of the provider's answers (only the fields we read). */
interface OpenMeteoPlace {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  feature_code?: string;
  country?: string;
  country_code?: string;
  admin1?: string;
  admin2?: string;
}
interface OpenMeteoSearchResponse {
  results?: OpenMeteoPlace[];
}
interface OpenMeteoElevationResponse {
  elevation?: (number | null)[];
}

/** Open-Meteo allows up to 100 coordinates per elevation request. */
const ELEVATION_BATCH = 100;

/**
 * Adapter for Open-Meteo (https://open-meteo.com): place search based on
 * GeoNames, and elevation from the Copernicus DEM (90 m). No key is needed for
 * non-commercial use. It translates the provider's answers into the port's
 * types; caching and the circuit breaker are added around it, not inside.
 */
export class OpenMeteoGeoProvider implements GeoProvider {
  readonly name = 'open-meteo';

  constructor(
    private readonly options: OpenMeteoOptions,
    private readonly fetchFn: FetchFn = (url, init) => fetch(url, init),
    private readonly sleep?: Sleep,
  ) {}

  async searchPlaces(search: PlaceSearch): Promise<GeoPlace[]> {
    const params = new URLSearchParams({ name: search.query, count: String(search.limit), language: search.language, format: 'json' });
    if (search.countryCode) params.set('countryCode', search.countryCode);
    const body = await getJson<OpenMeteoSearchResponse>(this.url(this.options.geocodingUrl, params), this.options, this.fetchFn, this.sleep);

    return (body.results ?? [])
      .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude))
      .map((p) => ({
        name: p.name,
        latitude: p.latitude,
        longitude: p.longitude,
        country: p.country ?? null,
        countryCode: p.country_code ?? null,
        region: p.admin1 ?? null,
        district: p.admin2 ?? null,
        elevationM: typeof p.elevation === 'number' ? p.elevation : null,
        featureCode: p.feature_code ?? null,
        providerId: String(p.id),
      }));
  }

  async elevations(points: GeoPoint[]): Promise<(number | null)[]> {
    const result: (number | null)[] = [];
    for (let i = 0; i < points.length; i += ELEVATION_BATCH) {
      const batch = points.slice(i, i + ELEVATION_BATCH);
      const params = new URLSearchParams({
        latitude: batch.map((p) => p.latitude).join(','),
        longitude: batch.map((p) => p.longitude).join(','),
      });
      const body = await getJson<OpenMeteoElevationResponse>(this.url(this.options.elevationUrl, params), this.options, this.fetchFn, this.sleep);
      const values = body.elevation ?? [];
      // The provider uses NaN-like values for sea/no data; keep only real numbers.
      batch.forEach((_, j) => result.push(typeof values[j] === 'number' && Number.isFinite(values[j]) ? values[j] : null));
    }
    return result;
  }

  private url(base: string, params: URLSearchParams): string {
    if (this.options.apiKey) params.set('apikey', this.options.apiKey);
    return `${base}?${params.toString()}`;
  }
}
