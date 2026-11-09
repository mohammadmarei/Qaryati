import { startApp, unique, type IntegrationApp } from './support/app';

/*
 * Review queue and audit log on real MySQL (ADR-0004, ADR-0006): every write stores its review entry and its
 * audit row together with the change, permissions come from real JWT logins, and deletes follow the rules
 * and foreign keys of the schema.
 */
describe('Review, audit and delete rules (MySQL)', () => {
  let api: IntegrationApp;

  beforeAll(async () => {
    api = await startApp();
  });
  afterAll(() => api.close());

  it('logs in every seeded role and refuses a wrong password', async () => {
    for (const role of ['admin', 'editor', 'reviewer', 'contributor'] as const) {
      expect(await api.auth(role)).toMatch(/^Bearer .+\..+\..+$/);
    }
    await api.http().post('/api/v1/auth/login').send({ email: 'admin@qaryati.test', password: 'wrong-password-123' }).expect(401);
  });

  it('a new record, its review entry and its audit row are all in the database after the write', async () => {
    const auth = await api.auth('contributor');
    const res = await api
      .http()
      .post('/api/v1/villages/3/landmarks')
      .set('Authorization', auth)
      .send({ nameAr: `معلم ${unique()}`, type: 'historic_building' })
      .expect(201);
    const id = res.body.id as number;

    const [row] = await api.sql<{ village_id: number; type: string }>('SELECT village_id, type FROM landmarks WHERE id = ?', [id]);
    expect(row).toMatchObject({ village_id: 3, type: 'historic_building' });
    const [review] = await api.sql<{ status: string }>(
      "SELECT status FROM verification WHERE entity_type = 'landmark' AND entity_id = ?",
      [id],
    );
    expect(review.status).toBe('pending');
    const audit = await api.sql<{ action: string; users_id: number }>(
      "SELECT action, users_id FROM audit_logs WHERE entity_type = 'landmark' AND entity_id = ?",
      [id],
    );
    expect(audit.map((a) => a.action)).toEqual(['create']);
    const [contributor] = await api.sql<{ id: number }>("SELECT id FROM users WHERE email = 'contributor@qaryati.test'");
    expect(audit[0].users_id).toBe(contributor.id);

    await api.http().delete(`/api/v1/landmarks/${id}`).set('Authorization', await api.auth('admin')).expect(204);
    expect(await api.sql("SELECT id FROM verification WHERE entity_type = 'landmark' AND entity_id = ?", [id])).toEqual([]);
    const after = await api.sql<{ action: string }>(
      "SELECT action FROM audit_logs WHERE entity_type = 'landmark' AND entity_id = ? ORDER BY id",
      [id],
    );
    expect(after.map((a) => a.action)).toEqual(['create', 'delete']);
  });

  it('the review workflow: verify, rejection needs notes, an edit sends the record back to pending', async () => {
    const event = await api
      .http()
      .post('/api/v1/villages/4/historical-events')
      .set('Authorization', await api.auth('contributor'))
      .send({ titleAr: `حدث للمراجعة ${unique()}`, eventDate: '1920-01-01', sourceId: 8 })
      .expect(201);
    const [{ id: verificationId }] = await api.sql<{ id: number }>(
      "SELECT id FROM verification WHERE entity_type = 'historical-event' AND entity_id = ?",
      [event.body.id],
    );

    await api.http().patch(`/api/v1/verifications/${verificationId}`).set('Authorization', await api.auth('contributor')).send({ status: 'verified' }).expect(403);
    await api.http().patch(`/api/v1/verifications/${verificationId}`).set('Authorization', await api.auth('reviewer')).send({ status: 'rejected' }).expect(400);
    await api.http().patch(`/api/v1/verifications/${verificationId}`).set('Authorization', await api.auth('reviewer')).send({ status: 'verified' }).expect(200);
    expect((await api.http().get(`/api/v1/historical-events/${event.body.id}`).expect(200)).body.verification.status).toBe('verified');

    await api.http().patch(`/api/v1/historical-events/${event.body.id}`).set('Authorization', await api.auth('editor')).send({ titleEng: 'Edited' }).expect(200);
    const [review] = await api.sql<{ status: string; verified_by: number | null }>('SELECT status, verified_by FROM verification WHERE id = ?', [verificationId]);
    expect(review).toMatchObject({ status: 'pending', verified_by: null });

    const audit = await api.sql<{ action: string }>(
      "SELECT action FROM audit_logs WHERE entity_type = 'historical-event' AND entity_id = ? ORDER BY id",
      [event.body.id],
    );
    expect(audit.map((a) => a.action)).toEqual(['create', 'verify', 'update']);

    await api.http().delete(`/api/v1/historical-events/${event.body.id}`).set('Authorization', await api.auth('admin')).expect(204);
  });

  it('roles: contributors create, editors update, only admins delete', async () => {
    const created = await api
      .http()
      .post('/api/v1/villages/4/facilities')
      .set('Authorization', await api.auth('contributor'))
      .send({ nameAr: `مرفق ${unique()}` })
      .expect(201);
    const path = `/api/v1/facilities/${created.body.id}`;
    await api.http().patch(path).set('Authorization', await api.auth('contributor')).send({ nameEng: 'x' }).expect(403);
    await api.http().patch(path).set('Authorization', await api.auth('editor')).send({ nameEng: 'Facility' }).expect(200);
    await api.http().delete(path).set('Authorization', await api.auth('editor')).expect(403);
    await api.http().delete(path).set('Authorization', await api.auth('admin')).expect(204);
    await api.http().get(path).expect(404);
  });

  it('a village with content cannot be deleted; once empty it can, and its names go with it', async () => {
    const village = await api
      .http()
      .post('/api/v1/villages')
      .set('Authorization', await api.auth('contributor'))
      .send({ currentName: `قرية للحذف ${unique()}`, governorateId: 2 })
      .expect(201);
    const id = village.body.id as number;
    const record = await api
      .http()
      .post(`/api/v1/villages/${id}/population-records`)
      .set('Authorization', await api.auth('contributor'))
      .send({ referenceYear: 1945, population: 300, sourceId: 1, typeOfFigure: 'estimate' })
      .expect(201);

    const blocked = await api.http().delete(`/api/v1/villages/${id}`).set('Authorization', await api.auth('admin')).expect(409);
    expect(blocked.body.error).toBe('VILLAGE_HAS_CONTENT');

    await api.http().delete(`/api/v1/population-records/${record.body.id}`).set('Authorization', await api.auth('admin')).expect(204);
    await api.http().delete(`/api/v1/villages/${id}`).set('Authorization', await api.auth('admin')).expect(204);
    expect(await api.sql('SELECT id FROM village WHERE id = ?', [id])).toEqual([]);
    expect(await api.sql('SELECT id FROM village_name WHERE village_id = ?', [id])).toEqual([]);
  });

  it('publishing a village needs a name, a governorate and coordinates (422 until it has them)', async () => {
    const village = await api
      .http()
      .post('/api/v1/villages')
      .set('Authorization', await api.auth('contributor'))
      .send({ currentName: `قرية للنشر ${unique()}` })
      .expect(201);
    const path = `/api/v1/villages/${village.body.id}`;
    const editor = await api.auth('editor');

    const refused = await api.http().patch(path).set('Authorization', editor).send({ recordStatus: 'published' }).expect(422);
    expect(refused.body.details.map((d: { field: string }) => d.field).sort()).toEqual(['coordinates', 'governorate']);
    await api.http().patch(path).set('Authorization', editor).send({ governorateId: 3, latitude: 31.9, longitude: 35.2, recordStatus: 'published' }).expect(200);
    const [row] = await api.sql<{ record_status: string; latitude: string }>('SELECT record_status, latitude FROM village WHERE id = ?', [village.body.id]);
    expect(row).toMatchObject({ record_status: 'published', latitude: '31.900000' });

    await api.http().delete(path).set('Authorization', await api.auth('admin')).expect(204);
  });
});
