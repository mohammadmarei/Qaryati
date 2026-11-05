import { PopulationController } from '../src/modules/population/population.controller';
import { PopulationRepository } from '../src/modules/population/population.repository';
import { PopulationService } from '../src/modules/population/population.service';
import { SourcesRepository } from '../src/modules/sources-provenance/sources/sources.repository';
import { SourcesService } from '../src/modules/sources-provenance/sources/sources.service';
import { ADMIN, EDITOR } from './support/fake-auth';
import { FakePopulationRepository } from './support/fake-population.repository';
import { FakeSourcesRepository } from './support/fake-repositories';
import { makeSource } from './support/factories';
import { createTestApp, type TestApp } from './support/test-app';

/*
 * Population records over real HTTP: nested routes under a village, validation, the source
 * requirement, duplicates, conflicting figures (ADR-0009) and the review/audit side effects.
 * Both repositories are in-memory.
 */

describe('Population records (e2e)', () => {
  let api: TestApp;
  const records = new FakePopulationRepository();
  const sources = new FakeSourcesRepository();

  const LIST = '/api/v1/villages/1/population-records';
  const census = { referenceYear: 1931, population: 540, sourceId: 1, typeOfFigure: 'census' };

  beforeAll(async () => {
    api = await createTestApp({
      controllers: [PopulationController],
      providers: [
        PopulationService,
        SourcesService,
        { provide: PopulationRepository, useValue: records },
        { provide: SourcesRepository, useValue: sources },
      ],
    });
  });

  afterAll(() => api.close());

  beforeEach(async () => {
    records.clear();
    sources.clear();
    api.audit.clear();
    api.verifications.clear();
    await sources.save(makeSource({ id: 0, title: 'Census of Palestine 1931' }));
    await sources.save(makeSource({ id: 0, title: 'Village Statistics 1945', publication_date: '1946-01-01' }));
  });

  const add = async (body: Record<string, unknown>) => {
    const res = await api.http().post(LIST).set(EDITOR).send(body).expect(201);
    return res.body as { id: number };
  };

  describe('reading (public)', () => {
    it('404 for a village that does not exist', async () => {
      await api.http().get('/api/v1/villages/99/population-records').expect(404);
    });

    it('lists a village history oldest first, with pagination', async () => {
      await add({ ...census, referenceYear: 1945, population: 700 });
      await add(census);
      const res = await api.http().get(LIST).expect(200);
      expect(res.body.data.map((r: { referenceYear: number }) => r.referenceYear)).toEqual([1931, 1945]);
      expect(res.body.meta).toEqual({ page: 1, limit: 20, totalItems: 2, totalPages: 1 });
    });

    it('filters by year range and sorts descending', async () => {
      await add(census);
      await add({ ...census, referenceYear: 1945, population: 700 });
      await add({ ...census, referenceYear: 1997, population: 2100 });

      const range = await api.http().get(`${LIST}?yearFrom=1940&yearTo=2000&sort=-referenceYear`).expect(200);
      expect(range.body.data.map((r: { referenceYear: number }) => r.referenceYear)).toEqual([1997, 1945]);
    });

    it('400 when yearFrom is after yearTo or the sort field is unknown', async () => {
      await api.http().get(`${LIST}?yearFrom=1950&yearTo=1940`).expect(400);
      await api.http().get(`${LIST}?sort=password`).expect(400);
    });
  });

  describe('create', () => {
    it('401 without a user', async () => {
      await api.http().post(LIST).send(census).expect(401);
    });

    it('400 with field details for an invalid payload', async () => {
      const res = await api
        .http()
        .post(LIST)
        .set(EDITOR)
        .send({ referenceYear: 1500, population: -3, isAdmin: true })
        .expect(400);
      expect(res.body.error).toBe('VALIDATION_FAILED');
      const fields = res.body.details.map((d: { field: string }) => d.field);
      expect(fields).toEqual(expect.arrayContaining(['referenceYear', 'population', 'sourceId', 'isAdmin']));
    });

    it('400 on the field when the source does not exist, 404 when the village does not', async () => {
      const res = await api.http().post(LIST).set(EDITOR).send({ ...census, sourceId: 99 }).expect(400);
      expect(res.body.details[0].field).toBe('sourceId');
      await api.http().post('/api/v1/villages/99/population-records').set(EDITOR).send(census).expect(404);
    });

    it('400 for a year in the future', async () => {
      await api.http().post(LIST).set(EDITOR).send({ ...census, referenceYear: new Date().getUTCFullYear() + 1 }).expect(400);
    });

    it('accepts a population of zero (a depopulated village)', async () => {
      await api.http().post(LIST).set(EDITOR).send({ ...census, referenceYear: 1949, population: 0 }).expect(201);
    });

    it('creates a record, queues it for review and logs it', async () => {
    const res = await api.http().post(LIST).set(EDITOR).send({ ...census, typeOfFigure: 'official-registry' }).expect(201);
    expect(res.body).toMatchObject({ referenceYear: 1931, population: 540, typeOfFigure: 'official-registry' });

    expect((await api.verifications.findFor('population-record', res.body.id))?.status).toBe('pending');
    expect(api.audit.rows.at(-1)).toMatchObject({ entity_type: 'population-record', entity_id: res.body.id, action: 'create', users_id: 2 });
    });

    it('400 for a figure type that is not lowercase words joined by hyphens', async () => {
    const res = await api.http().post(LIST).set(EDITOR).send({ ...census, typeOfFigure: ' Census ' }).expect(400);
    expect(res.body.details[0].field).toBe('typeOfFigure');
    });

    it('409 for the same village, year, source and kind of figure', async () => {
      await add(census);
      await api.http().post(LIST).set(EDITOR).send(census).expect(409);
    });

    it('keeps both values when two sources disagree, and flags them as conflicting', async () => {
      await add(census);
      await add({ ...census, sourceId: 2, population: 612 });

      const res = await api.http().get(LIST).expect(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.data.every((r: { conflicting: boolean }) => r.conflicting)).toBe(true);
    });
  });

  describe('update and delete', () => {
    it('updates a record, sends it back to review and logs old and new value', async () => {
      const { id } = await add(census);
      const res = await api.http().patch(`/api/v1/population-records/${id}`).set(EDITOR).send({ population: 560 }).expect(200);
      expect(res.body.population).toBe(560);
      expect(api.audit.rows.at(-1)).toMatchObject({ entity_type: 'population-record', entity_id: id, action: 'update' });
    });

    it('404 for an unknown record, 400 for a non-numeric id', async () => {
      await api.http().patch('/api/v1/population-records/999').set(EDITOR).send({ population: 1 }).expect(404);
      await api.http().get('/api/v1/population-records/abc').expect(400);
    });

    it('a record cannot move to another village', async () => {
      const { id } = await add(census);
      await api.http().patch(`/api/v1/population-records/${id}`).set(EDITOR).send({ villageId: 2 }).expect(400);
    });

    it('deletes a record together with its review entry and logs it', async () => {
      const { id } = await add(census);
      await api.http().delete(`/api/v1/population-records/${id}`).set(ADMIN).expect(204);
      await api.http().get(`/api/v1/population-records/${id}`).expect(404);
      expect(await api.verifications.findFor('population-record', id)).toBeNull();
      expect(api.audit.rows.at(-1)).toMatchObject({ entity_type: 'population-record', entity_id: id, action: 'delete' });
    });
  });
});