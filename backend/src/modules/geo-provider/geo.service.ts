import { Inject, Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../core/config/app-config.service';
import { GeoProviderUnavailableError, GeoRequestFailed } from './geo-errors';
import { GEO_PROVIDER, type GeoPlace, type GeoPoint, type GeoProvider } from './geo-provider.port';
import { isInPalestine } from './geo-region';
import { CircuitBreaker } from './resilience/circuit-breaker';
import { TtlCache } from './resilience/ttl-cache';

export interface PlaceSearchOptions {
  language?: 'ar' | 'en';
  limit?: number;
  countryCode?: string;
  /** Keep only places inside historic Palestine (default true). */
  withinPalestine?: boolean;
}

export interface PlaceSearchResult {
  provider: string;
  cached: boolean;
  places: GeoPlace[];
}

export interface ElevationResult {
  provider: string;
  cached: boolean;
  latitude: number;
  longitude: number;
  elevationM: number | null;
}

export interface GeoStatus {
  provider: string;
  circuit: 'closed' | 'open' | 'half-open';
  cacheEntries: number;
}

/** Search asks the provider for more results than needed, because some are filtered out by region. */
const SEARCH_OVERFETCH = 3;
const MAX_PROVIDER_RESULTS = 100;
/** ~1 m: points closer than this share a cache entry. */
const COORDINATE_DECIMALS = 5;

/**
 * Geo lookups for the rest of the application (ADR-0007).
 *
 * Around the provider (the port) it adds:
 * - a **cache** of successful answers (time limit + maximum size), shared by
 *   all requests, so the same village is not looked up twice;
 * - a **circuit breaker**: after repeated failures the provider is skipped for
 *   a while and callers get `503 GEO_PROVIDER_UNAVAILABLE` at once;
 * - one error for every provider problem, so callers never see provider details.
 *
 * Timeouts and retries happen per HTTP call, inside the adapter.
 */
@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);
  private readonly searchCache: TtlCache<GeoPlace[]>;
  private readonly elevationCache: TtlCache<number | null>;
  private readonly breaker: CircuitBreaker;

  constructor(
    @Inject(GEO_PROVIDER) private readonly provider: GeoProvider,
    config: AppConfigService,
  ) {
    const geo = config.geo;
    this.searchCache = new TtlCache(geo.cacheTtlMs, geo.cacheMaxEntries);
    this.elevationCache = new TtlCache(geo.cacheTtlMs, geo.cacheMaxEntries);
    this.breaker = new CircuitBreaker(geo.circuitThreshold, geo.circuitCooldownMs);
  }

  async searchPlaces(query: string, options: PlaceSearchOptions = {}): Promise<PlaceSearchResult> {
    const language = options.language ?? 'ar';
    const limit = options.limit ?? 10;
    const withinPalestine = options.withinPalestine ?? true;
    const countryCode = options.countryCode?.toUpperCase();
    const normalised = query.trim().replace(/\s+/g, ' ');
    const key = ['search', language, countryCode ?? '*', withinPalestine ? 'ps' : 'world', normalised.toLowerCase()].join('|');

    const { value, hit } = await this.searchCache.getOrLoad(key, () =>
      this.call('search', () =>
        this.provider.searchPlaces({
          query: normalised,
          language,
          countryCode,
          limit: Math.min(MAX_PROVIDER_RESULTS, withinPalestine ? limit * SEARCH_OVERFETCH : limit),
        }),
      ).then((places) => (withinPalestine ? places.filter(isInPalestine) : places)),
    );
    return { provider: this.provider.name, cached: hit, places: value.slice(0, limit) };
  }

  async elevation(point: GeoPoint): Promise<ElevationResult> {
    const [result] = await this.elevations([point]);
    return result;
  }

  /** Elevations for several points; only the ones not in the cache are requested, in one call. */
  async elevations(points: GeoPoint[]): Promise<ElevationResult[]> {
    const keys = points.map(elevationKey);
    const known = keys.map((k) => this.elevationCache.get(k));
    const missing = points.filter((_, i) => known[i] === undefined);

    let fetched: (number | null)[] = [];
    if (missing.length > 0) {
      fetched = await this.call('elevation', () => this.provider.elevations(missing));
      missing.forEach((p, i) => this.elevationCache.set(elevationKey(p), fetched[i] ?? null));
    }

    let next = 0;
    return points.map((p, i) => {
      const cached = known[i] !== undefined;
      const elevationM = cached ? (known[i] as number | null) : (fetched[next++] ?? null);
      return { provider: this.provider.name, cached, latitude: p.latitude, longitude: p.longitude, elevationM };
    });
  }

  status(): GeoStatus {
    return { provider: this.provider.name, circuit: this.breaker.state, cacheEntries: this.searchCache.size + this.elevationCache.size };
  }

  /** Runs a provider call through the circuit breaker and turns any failure into one domain error. */
  private async call<T>(operation: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await this.breaker.run(
        fn,
        () => new GeoProviderUnavailableError('The external map service is temporarily skipped after repeated failures; try again later'),
        // A request the provider rejects as invalid (4xx) says nothing about its health.
        (err) => !(err instanceof GeoRequestFailed) || err.retryable,
      );
    } catch (err) {
      if (err instanceof GeoProviderUnavailableError) throw err;
      this.logger.warn({ msg: 'Geo provider call failed', provider: this.provider.name, operation, cause: (err as Error).message });
      throw new GeoProviderUnavailableError();
    }
  }
}

function elevationKey(p: GeoPoint): string {
  return `${p.latitude.toFixed(COORDINATE_DECIMALS)},${p.longitude.toFixed(COORDINATE_DECIMALS)}`;
}
