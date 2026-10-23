import { buildConfig } from '../../core/config/configuration';

const base = { DB_HOST: 'db', DB_USERNAME: 'u', DB_PASSWORD: 'p', DB_DATABASE: 'q', JWT_SECRET: 'x'.repeat(32) };

describe('geo settings', () => {
  it('has working defaults (Open-Meteo, 3 s timeout, 2 retries, 1 day cache)', () => {
    expect(buildConfig(base).geo).toEqual({
      geocodingUrl: 'https://geocoding-api.open-meteo.com/v1/search',
      elevationUrl: 'https://api.open-meteo.com/v1/elevation',
      apiKey: undefined,
      timeoutMs: 3000,
      retries: 2,
      retryDelayMs: 200,
      cacheTtlMs: 86_400_000,
      cacheMaxEntries: 1000,
      circuitThreshold: 5,
      circuitCooldownMs: 30_000,
    });
  });

  it('reads overrides from the environment', () => {
    const geo = buildConfig({ ...base, GEO_TIMEOUT_MS: '1500', GEO_RETRIES: '0', GEO_CACHE_TTL: '60', GEO_ELEVATION_URL: 'http://localhost:8081/v1/elevation' }).geo;
    expect(geo).toMatchObject({ timeoutMs: 1500, retries: 0, cacheTtlMs: 60_000, elevationUrl: 'http://localhost:8081/v1/elevation' });
  });

  it('refuses to start with invalid values', () => {
    expect(() => buildConfig({ ...base, GEO_GEOCODING_URL: 'not a url' })).toThrow(/GEO_GEOCODING_URL/);
    expect(() => buildConfig({ ...base, GEO_RETRIES: '9' })).toThrow(/GEO_RETRIES/);
  });
});
