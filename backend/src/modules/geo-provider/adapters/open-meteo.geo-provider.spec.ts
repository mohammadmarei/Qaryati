import type { FetchFn } from '../resilience/http-json-client';
import { OpenMeteoGeoProvider } from './open-meteo.geo-provider';

const options = { geocodingUrl: 'https://geo.test/v1/search', elevationUrl: 'https://geo.test/v1/elevation', timeoutMs: 100, retries: 0, retryDelayMs: 0 };
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe('OpenMeteoGeoProvider', () => {
  it('builds the search request and maps the answer to the port types', async () => {
    const fetchFn = jest.fn(async () =>
      json({
        results: [
          { id: 281124, name: 'لفتا', latitude: 31.795, longitude: 35.196, elevation: 700, feature_code: 'PPLQ', country: 'Israel', country_code: 'IL', admin1: 'Jerusalem' },
        ],
      }),
    );
    const provider = new OpenMeteoGeoProvider(options, fetchFn as unknown as FetchFn);
    const places = await provider.searchPlaces({ query: 'لفتا', language: 'ar', limit: 5, countryCode: 'PS' });

    const url = new URL((fetchFn.mock.calls[0] as unknown as [string])[0]);
    expect(url.origin + url.pathname).toBe('https://geo.test/v1/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({ name: 'لفتا', count: '5', language: 'ar', format: 'json', countryCode: 'PS' });
    expect(places).toEqual([
      {
        name: 'لفتا',
        latitude: 31.795,
        longitude: 35.196,
        country: 'Israel',
        countryCode: 'IL',
        region: 'Jerusalem',
        district: null,
        elevationM: 700,
        featureCode: 'PPLQ',
        providerId: '281124',
      },
    ]);
  });

  it('returns an empty list when nothing is found', async () => {
    const provider = new OpenMeteoGeoProvider(options, (async () => json({ generationtime_ms: 1 })) as unknown as FetchFn);
    await expect(provider.searchPlaces({ query: 'zzzz', language: 'en', limit: 5 })).resolves.toEqual([]);
  });

  it('adds the API key only when one is configured', async () => {
    const fetchFn = jest.fn(async () => json({ results: [] }));
    await new OpenMeteoGeoProvider({ ...options, apiKey: 'k-1' }, fetchFn as unknown as FetchFn).searchPlaces({ query: 'Lifta', language: 'en', limit: 1 });
    expect(new URL((fetchFn.mock.calls[0] as unknown as [string])[0]).searchParams.get('apikey')).toBe('k-1');
  });

  it('asks for elevations in batches of 100 and keeps the order', async () => {
    const fetchFn = jest.fn(async (url: string) => {
      const lats = new URL(url).searchParams.get('latitude')!.split(',');
      return json({ elevation: lats.map((l) => Number(l) * 10) });
    });
    const points = Array.from({ length: 150 }, (_, i) => ({ latitude: i, longitude: 35 }));
    const result = await new OpenMeteoGeoProvider(options, fetchFn as unknown as FetchFn).elevations(points);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(150);
    expect(result[0]).toBe(0);
    expect(result[149]).toBe(1490);
  });

  it('returns null where the provider has no number', async () => {
    const provider = new OpenMeteoGeoProvider(options, (async () => json({ elevation: [null] })) as unknown as FetchFn);
    await expect(provider.elevations([{ latitude: 31.5, longitude: 34.4 }])).resolves.toEqual([null]);
  });
});
