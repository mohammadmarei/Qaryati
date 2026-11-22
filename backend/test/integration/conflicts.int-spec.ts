import { startApp, unique, type IntegrationApp } from './support/app';

/*
 * Conflicting data on real MySQL (ADR-0008): the raw GROUP BY ... HAVING COUNT(DISTINCT ...) queries that
 * flag disagreeing records, and the data-quality report built on them. Each test adds its own records to a
 * seeded village and removes them at the end.
 */
describe('Conflicting data (MySQL)', () => {
  let api: IntegrationApp;
  const created: string[] = [];

  async function post(path: string, body: object, status = 201) {
    const auth = await api.auth('admin');
    const res = await api.http().post(`/api/v1${path}`).set('Authorization', auth).send(body).expect(status);
    return res.body;
  }

  beforeAll(async () => {
    api = await startApp();
  });
  afterAll(async () => {
    const auth = await api.auth('admin');
    for (const path of created.reverse()) await api.http().delete(`/api/v1${path}`).set('Authorization', auth);
    await api.close();
  });

  it('population: same village, year and kind with different values are both kept and flagged', async () => {
    const a = await post('/villages/2/population-records', { referenceYear: 1912, population: 640, sourceId: 1, typeOfFigure: 'census' });
    const b = await post('/villages/2/population-records', { referenceYear: 1912, population: 710, sourceId: 2, typeOfFigure: 'census' });
    const other = await post('/villages/2/population-records', { referenceYear: 1912, population: 900, sourceId: 3, typeOfFigure: 'estimate' });
    created.push(`/population-records/${a.id}`, `/population-records/${b.id}`, `/population-records/${other.id}`);

    const list = await api.http().get('/api/v1/villages/2/population-records?limit=100').expect(200);
    const flag = (id: number) => list.body.data.find((r: { id: number }) => r.id === id)?.conflicting;
    expect(flag(a.id)).toBe(true);
    expect(flag(b.id)).toBe(true);
    // A figure of another kind (estimate vs census) never conflicts.
    expect(flag(other.id)).toBe(false);
  });

  it('population: the exact same figure from the same source is a 409, not a second row', async () => {
    const tagYear = 1931;
    const first = await post('/villages/5/population-records', { referenceYear: tagYear, population: 1200, sourceId: 4, typeOfFigure: 'census' });
    created.push(`/population-records/${first.id}`);
    await post('/villages/5/population-records', { referenceYear: tagYear, population: 1200, sourceId: 4, typeOfFigure: 'census' }, 409);
  });

  it('historical events: the same title with two different dates is flagged; undated events are not', async () => {
    const title = `حدث متعارض ${unique()}`;
    const a = await post('/villages/2/historical-events', { titleAr: title, eventDate: '1910-05-01', sourceId: 1 });
    const b = await post('/villages/2/historical-events', { titleAr: title, eventDate: '1911-05-01', sourceId: 2 });
    const undated = await post('/villages/2/historical-events', { titleAr: `${title} بلا تاريخ` });
    created.push(`/historical-events/${a.id}`, `/historical-events/${b.id}`, `/historical-events/${undated.id}`);

    expect((await api.http().get(`/api/v1/historical-events/${a.id}`).expect(200)).body.conflicting).toBe(true);
    expect((await api.http().get(`/api/v1/historical-events/${b.id}`).expect(200)).body.conflicting).toBe(true);
    expect((await api.http().get(`/api/v1/historical-events/${undated.id}`).expect(200)).body.conflicting).toBe(false);

    // The timeline puts dated events first, oldest first, and undated ones last.
    const timeline = await api.http().get('/api/v1/villages/2/historical-events?limit=100').expect(200);
    const dates = timeline.body.data.map((e: { eventDate: string | null }) => e.eventDate);
    const firstNull = dates.indexOf(null);
    const dated = firstNull === -1 ? dates : dates.slice(0, firstNull);
    expect(dated).toEqual([...dated].sort());
    if (firstNull !== -1) expect(dates.slice(firstNull).every((d: string | null) => d === null)).toBe(true);
  });

  it('facilities: two sources with different counts of the same facility are both flagged', async () => {
    const name = `مدرسة ${unique()}`;
    const a = await post('/villages/2/facilities', { nameAr: name, type: 'school', count: 2, sourceId: 1 });
    const b = await post('/villages/2/facilities', { nameAr: name, type: 'school', count: 3, sourceId: 2 });
    created.push(`/facilities/${a.id}`, `/facilities/${b.id}`);
    expect((await api.http().get(`/api/v1/facilities/${a.id}`).expect(200)).body.conflicting).toBe(true);
    expect((await api.http().get(`/api/v1/facilities/${b.id}`).expect(200)).body.conflicting).toBe(true);
  });

  it('nearby villages: the same pair in either direction with distances more than 10 % apart is flagged', async () => {
    const a = await post('/villages/2/relations', { relatedVillageId: 6, distanceKm: 20, sourceId: 1 });
    const b = await post('/villages/6/relations', { relatedVillageId: 2, distanceKm: 30, sourceId: 2 });
    created.push(`/village-relations/${a.id}`, `/village-relations/${b.id}`);
    expect((await api.http().get(`/api/v1/village-relations/${a.id}`).expect(200)).body.conflicting).toBe(true);
  });

  it('the data-quality report lists the open conflicts with both values and their sources', async () => {
    const auth = await api.auth('reviewer');
    const res = await api.http().get('/api/v1/data-quality/conflicts?limit=100').set('Authorization', auth).expect(200);
    const population = res.body.data.find(
      (c: { type: string; village: { id: number }; key: { referenceYear?: number } }) =>
        c.type === 'population-record' && c.village.id === 2 && c.key.referenceYear === 1912,
    );
    expect(population).toBeDefined();
    expect(population.values.map((v: { value: number }) => v.value).sort()).toEqual([640, 710]);
    expect(population.values.every((v: { source: { id: number } | null }) => v.source !== null)).toBe(true);
  });
});
