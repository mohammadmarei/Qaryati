import { startApp, type IntegrationApp } from './support/app';

/*
 * The composed village page on real MySQL (ADR-0011): every section comes from its module's real query,
 * and the second request is served from the cache.
 */
describe('Village profile (MySQL)', () => {
  let api: IntegrationApp;

  beforeAll(async () => {
    api = await startApp();
  });
  afterAll(() => api.close());

  it('returns every section of a seeded village with the same items as the section endpoints', async () => {
    const res = await api.http().get('/api/v1/villages/3/profile').expect(200);
    const profile = res.body;
    expect(profile.village).toMatchObject({ id: 3, english_name: 'Battir' });

    for (const [key, path] of [
      ['population', 'population-records'],
      ['historicalEvents', 'historical-events'],
      ['landmarks', 'landmarks'],
      ['facilities', 'facilities'],
      ['economicActivities', 'economic-activities'],
      ['agriculturalProducts', 'agricultural-products'],
    ] as const) {
      const section = await api.http().get(`/api/v1/villages/3/${path}?limit=100`).expect(200);
      expect(profile[key].meta.totalItems).toBe(section.body.meta.totalItems);
      expect(profile[key].data.map((x: { id?: number; productId?: number }) => x.id ?? x.productId)).toEqual(
        section.body.data.map((x: { id?: number; productId?: number }) => x.id ?? x.productId),
      );
    }
    expect(Array.isArray(profile.missing)).toBe(true);
  });

  it('serves the second request from the cache and never caches a 404', async () => {
    const first = await api.http().get('/api/v1/villages/4/profile').expect(200);
    const second = await api.http().get('/api/v1/villages/4/profile').expect(200);
    expect([first.headers['x-cache'], second.headers['x-cache']]).toEqual(['MISS', 'HIT']);
    expect(second.headers['cache-control']).toBe('public, max-age=30');

    const missing = await api.http().get('/api/v1/villages/999999/profile').expect(404);
    expect(missing.headers['cache-control']).toBeUndefined();
  });
});
