import 'reflect-metadata';
import type { AppConfigService } from '../../core/config/app-config.service';
import { GeoProviderUnavailableError, GeoRequestFailed } from './geo-errors';
import type { GeoPlace, GeoProvider, PlaceSearch } from './geo-provider.port';
import { GeoService } from './geo.service';

const settings = {
  geocodingUrl: 'x',
  elevationUrl: 'x',
  timeoutMs: 100,
  retries: 0,
  retryDelayMs: 0,
  cacheTtlMs: 60_000,
  cacheMaxEntries: 100,
  circuitThreshold: 2,
  circuitCooldownMs: 60_000,
};

function place(name: string, latitude: number, longitude: number): GeoPlace {
  return { name, latitude, longitude, country: null, countryCode: null, region: null, district: null, elevationM: null, featureCode: 'PPL', providerId: name };
}

describe('GeoService', () => {
  let provider: jest.Mocked<GeoProvider>;
  let service: GeoService;

  beforeEach(() => {
    provider = {
      name: 'fake',
      searchPlaces: jest.fn(async (_search: PlaceSearch) => [place('Lifta', 31.795, 35.196), place('Lifta (elsewhere)', 40, 10)]),
      elevations: jest.fn(async (points) => points.map((p) => Math.round(p.latitude * 10))),
    };
    service = new GeoService(provider, { geo: settings } as unknown as AppConfigService);
  });

  describe('searchPlaces', () => {
    it('keeps only places inside historic Palestine by default', async () => {
      const res = await service.searchPlaces('Lifta');
      expect(res).toEqual({ provider: 'fake', cached: false, places: [place('Lifta', 31.795, 35.196)] });
    });

    it('can search worldwide', async () => {
      const res = await service.searchPlaces('Lifta', { withinPalestine: false });
      expect(res.places).toHaveLength(2);
    });

    it('asks the provider for extra results to make up for the region filter, and cuts to the limit', async () => {
      await service.searchPlaces('Lifta', { limit: 1, language: 'en', countryCode: 'ps' });
      expect(provider.searchPlaces).toHaveBeenCalledWith({ query: 'Lifta', language: 'en', countryCode: 'PS', limit: 3 });
    });

    it('serves the same search from the cache, ignoring case and extra spaces', async () => {
      await service.searchPlaces('Lifta');
      const second = await service.searchPlaces('  lifta ');
      expect(second.cached).toBe(true);
      expect(provider.searchPlaces).toHaveBeenCalledTimes(1);
    });
  });

  describe('elevations', () => {
    it('requests only the points that are not cached, in one call', async () => {
      await service.elevation({ latitude: 31.7, longitude: 35.2 });
      const res = await service.elevations([
        { latitude: 31.7, longitude: 35.2 },
        { latitude: 32.1, longitude: 35.3 },
      ]);
      expect(provider.elevations).toHaveBeenLastCalledWith([{ latitude: 32.1, longitude: 35.3 }]);
      expect(res.map((r) => [r.cached, r.elevationM])).toEqual([
        [true, 317],
        [false, 321],
      ]);
    });
  });

  describe('when the provider fails', () => {
    it('turns any provider error into 503 GEO_PROVIDER_UNAVAILABLE', async () => {
      provider.searchPlaces.mockRejectedValue(new GeoRequestFailed('Timed out after 100 ms', true));
      const error = await service.searchPlaces('Lifta').catch((e: unknown) => e);
      expect(error).toBeInstanceOf(GeoProviderUnavailableError);
      expect(error).toMatchObject({ statusCode: 503, code: 'GEO_PROVIDER_UNAVAILABLE' });
    });

    it('skips the provider after repeated failures', async () => {
      provider.elevations.mockRejectedValue(new GeoRequestFailed('HTTP 503', true, 503));
      for (let i = 0; i < 2; i++) await expect(service.elevation({ latitude: i, longitude: 0 })).rejects.toBeInstanceOf(GeoProviderUnavailableError);
      expect(service.status().circuit).toBe('open');
      await expect(service.elevation({ latitude: 9, longitude: 0 })).rejects.toThrow(/temporarily skipped/);
      expect(provider.elevations).toHaveBeenCalledTimes(2);
    });

    it('a rejected request (4xx) does not count against the provider', async () => {
      provider.elevations.mockRejectedValue(new GeoRequestFailed('HTTP 400', false, 400));
      for (let i = 0; i < 3; i++) await expect(service.elevation({ latitude: i, longitude: 0 })).rejects.toBeInstanceOf(GeoProviderUnavailableError);
      expect(service.status().circuit).toBe('closed');
    });

    it('still answers cached lookups while the provider is down', async () => {
      await service.elevation({ latitude: 31.7, longitude: 35.2 });
      provider.elevations.mockRejectedValue(new GeoRequestFailed('down', true));
      await expect(service.elevation({ latitude: 31.7, longitude: 35.2 })).resolves.toMatchObject({ cached: true, elevationM: 317 });
    });
  });

  it('reports its state', async () => {
    await service.searchPlaces('Lifta');
    expect(service.status()).toEqual({ provider: 'fake', circuit: 'closed', cacheEntries: 1 });
  });
});
