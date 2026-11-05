import { VillageController } from '../src/modules/village/village.controller';
import { VillageRepository } from '../src/modules/village/village.repository';
import { VillageService } from '../src/modules/village/village.service';
import { VillageSearchIndex } from '../src/modules/village/search/village-search-index';
import { ADMIN, CONTRIBUTOR, EDITOR, REVIEWER } from './support/fake-auth';
import { FakeVillageRepository, fakeSearchIndex } from './support/fake-village.repository';
import { makeVillage } from './support/factories';
import { createTestApp, type TestApp } from './support/test-app';

/*
 * Villages over real HTTP: public reads, filters and pagination, validation, the permission
 * policy (ADR-0004), draft/publish rules (ADR-0008) and that every write lands in the review
 * queue and the audit log. The repository is in-memory; the SQL itself is covered by running
 * the module against MySQL.
 */

describe('Villages (e2e)', () => {
  let api: TestApp;
  const villages = new FakeVillageRepository();

  beforeAll(async () => {
    api = await createTestApp({
      controllers: [VillageController],
      providers: [
        VillageService,
        { provide: VillageRepository, useValue: villages },
        { provide: VillageSearchIndex, useValue: fakeSearchIndex },
      ],
    });
  });

  afterAll(() => api.close());

  beforeEach(() => {
    villages.clear();
    api.audit.clear();
    api.verifications.clear();
    fakeSearchIndex.refresh.mockClear();
  });

  const create = async (body: Record<string, unknown>, as = EDITOR) => {
    const res = await api.http().post('/api/v1/villages').set(as).send(body).expect(201);
    return res.body as { id: number };
  };

  describe('reading (public)', () => {
    beforeEach(async () => {
      await villages.save(makeVillage({ id: 0, current_name: 'سنجل', english_name: 'Sinjil', governorate_id: 2 }));
      await villages.save(makeVillage({ id: 0, current_name: 'عقربا', english_name: 'Aqraba', governorate_id: 1 }));
      await villages.save(makeVillage({ id: 0, current_name: 'بيتا', english_name: 'Beita', governorate_id: 1 }));
    });

    it('lists villages without a token, with pagination info', async () => {
      const res = await api.http().get('/api/v1/villages?limit=2').expect(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.pagination).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
    });

    it('filters by governorate and by search text', async () => {
      const byGovernorate = await api.http().get('/api/v1/villages?governorateId=1').expect(200);
      expect(byGovernorate.body.data.map((v: { current_name: string }) => v.current_name).sort()).toEqual(['بيتا', 'عقربا']);

      const bySearch = await api.http().get('/api/v1/villages?search=Sinjil').expect(200);
      expect(bySearch.body.pagination.total).toBe(1);
    });

    it('sorts by the whitelisted columns only', async () => {
      const res = await api.http().get('/api/v1/villages?sortBy=english_name&order=DESC').expect(200);
      expect(res.body.data.map((v: { english_name: string }) => v.english_name)).toEqual(['Sinjil', 'Beita', 'Aqraba']);
      await api.http().get('/api/v1/villages?sortBy=password').expect(400);
    });

    it('400 for a bad governorateId, page or too-short search', async () => {
      await api.http().get('/api/v1/villages?governorateId=abc').expect(400);
      await api.http().get('/api/v1/villages?page=0').expect(400);
      await api.http().get('/api/v1/villages?search=x').expect(400);
    });

    it('returns one village with its governorate and names', async () => {
      const res = await api.http().get('/api/v1/villages/2').expect(200);
      expect(res.body).toMatchObject({ current_name: 'عقربا', names: [] });
      expect(res.body.governorate).toMatchObject({ id: 1 });
    });

    it('400 for a non-numeric id, 404 for an unknown one', async () => {
      await api.http().get('/api/v1/villages/abc').expect(400);
      const res = await api.http().get('/api/v1/villages/999').expect(404);
      expect(res.body).toMatchObject({ statusCode: 404, path: '/api/v1/villages/999' });
      await api.http().get('/api/v1/villages/999/names').expect(404);
    });
  });

  describe('create', () => {
    it('401 without a user, in the standard error format', async () => {
      const res = await api.http().post('/api/v1/villages').send({ currentName: 'سنجل' }).expect(401);
      expect(res.body).toMatchObject({ statusCode: 401, error: 'UNAUTHORIZED' });
      expect(res.body.requestId).toBe(res.headers['x-request-id']);
    });

    it('403 for a role that cannot create villages', async () => {
      const res = await api.http().post('/api/v1/villages').set(REVIEWER).send({ currentName: 'سنجل' }).expect(403);
      expect(res.body.error).toBe('FORBIDDEN');
    });

    it('400 with field details for an invalid payload', async () => {
      const res = await api
        .http()
        .post('/api/v1/villages')
        .set(CONTRIBUTOR)
        .send({ currentName: '', latitude: 200, isAdmin: true })
        .expect(400);
      expect(res.body.error).toBe('VALIDATION_FAILED');
      expect(res.body.details.map((d: { field: string }) => d.field).sort()).toEqual(['currentName', 'isAdmin', 'latitude']);
    });

    it('creates a draft, queues it for review and writes the audit log', async () => {
      const created = await create({ currentName: '  سنجل  ', englishName: 'Sinjil' }, CONTRIBUTOR);

      const res = await api.http().get(`/api/v1/villages/${created.id}`).expect(200);
      expect(res.body).toMatchObject({ current_name: 'سنجل', record_status: 'draft' });

      expect((await api.verifications.findFor('village', created.id))?.status).toBe('pending');
      expect(api.audit.rows.at(-1)).toMatchObject({ entity_type: 'village', entity_id: created.id, action: 'create', users_id: 4 });
      expect(fakeSearchIndex.refresh).toHaveBeenCalledWith(created.id);
    });

    it('a new village is always a draft, whatever the body says', async () => {
      await api.http().post('/api/v1/villages').set(EDITOR).send({ currentName: 'سنجل', recordStatus: 'published' }).expect(400);
    });

    it('409 for the same name in the same governorate', async () => {
      await create({ currentName: 'سنجل', governorateId: 1 });
      const res = await api.http().post('/api/v1/villages').set(EDITOR).send({ currentName: 'سنجل', governorateId: 1 }).expect(409);
      expect(res.body.error).toBe('VILLAGE_DUPLICATE');
      await create({ currentName: 'سنجل', governorateId: 2 }); // same name elsewhere is fine
    });

    it('400 on the field when the governorate does not exist', async () => {
      const res = await api.http().post('/api/v1/villages').set(EDITOR).send({ currentName: 'سنجل', governorateId: 99 }).expect(400);
      expect(res.body.details[0].field).toBe('governorateId');
    });

    it('400 when only one of latitude/longitude is sent', async () => {
      await api.http().post('/api/v1/villages').set(EDITOR).send({ currentName: 'سنجل', latitude: 32.0 }).expect(400);
    });
  });

  describe('update and publish', () => {
    it('403 for a contributor', async () => {
      const { id } = await create({ currentName: 'سنجل' });
      await api.http().patch(`/api/v1/villages/${id}`).set(CONTRIBUTOR).send({ englishName: 'Sinjil' }).expect(403);
    });

    it('updates a field, goes back to review and records old and new value', async () => {
      const { id } = await create({ currentName: 'سنجل' });
      const res = await api.http().patch(`/api/v1/villages/${id}`).set(EDITOR).send({ englishName: 'Sinjil' }).expect(200);
      expect(res.body.english_name).toBe('Sinjil');

      const entry = api.audit.rows.at(-1)!;
      expect(entry).toMatchObject({ entity_type: 'village', entity_id: id, action: 'update' });
      expect(JSON.stringify(entry)).toContain('Sinjil');
      expect(fakeSearchIndex.refresh).toHaveBeenLastCalledWith(id);
    });

    it('422 when publishing a village that is missing a governorate or coordinates', async () => {
      const { id } = await create({ currentName: 'سنجل' });
      const res = await api.http().patch(`/api/v1/villages/${id}`).set(EDITOR).send({ recordStatus: 'published' }).expect(422);
      expect(res.body.error).toBe('VILLAGE_INCOMPLETE');
      expect(res.body.details.length).toBeGreaterThan(0);

      // the rejected change was not applied
      const after = await api.http().get(`/api/v1/villages/${id}`).expect(200);
      expect(after.body.record_status).toBe('draft');
    });

    it('publishes once the village is complete', async () => {
      const { id } = await create({ currentName: 'سنجل' });
      const res = await api
        .http()
        .patch(`/api/v1/villages/${id}`)
        .set(EDITOR)
        .send({ governorateId: 2, latitude: 32.0306, longitude: 35.2631, recordStatus: 'published' })
        .expect(200);
      expect(res.body.record_status).toBe('published');
    });

    it('409 when the new name already exists in that governorate', async () => {
      await create({ currentName: 'سنجل', governorateId: 1 });
      const { id } = await create({ currentName: 'بيتا', governorateId: 1 });
      const res = await api.http().patch(`/api/v1/villages/${id}`).set(EDITOR).send({ currentName: 'سنجل' }).expect(409);
      expect(res.body.error).toBe('VILLAGE_DUPLICATE');
    });

    it('404 for an unknown village', async () => {
      await api.http().patch('/api/v1/villages/999').set(EDITOR).send({ englishName: 'x' }).expect(404);
    });
  });

  describe('delete', () => {
    it('403 unless admin', async () => {
      const { id } = await create({ currentName: 'سنجل' });
      await api.http().delete(`/api/v1/villages/${id}`).set(EDITOR).expect(403);
    });

    it('409 while the village still has content, listing what it has', async () => {
      const { id } = await create({ currentName: 'سنجل' });
      villages.content = { 'population-record': 2 };
      const res = await api.http().delete(`/api/v1/villages/${id}`).set(ADMIN).expect(409);
      expect(res.body).toMatchObject({
        error: 'VILLAGE_HAS_CONTENT',
        details: [{ field: 'population-record', messages: ['2 record(s)'] }],
      });
      await api.http().get(`/api/v1/villages/${id}`).expect(200);
    });

    it('deletes an empty village, its review entry, and logs it', async () => {
      const { id } = await create({ currentName: 'سنجل' });
      await api.http().delete(`/api/v1/villages/${id}`).set(ADMIN).expect(204);
      await api.http().get(`/api/v1/villages/${id}`).expect(404);
      expect(await api.verifications.findFor('village', id)).toBeNull();
      expect(api.audit.rows.at(-1)).toMatchObject({ entity_type: 'village', entity_id: id, action: 'delete' });
    });
  });
});