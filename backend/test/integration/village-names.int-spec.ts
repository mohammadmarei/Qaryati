import { startApp, unique, type IntegrationApp } from './support/app';

/*
 * Village names on real MySQL: the migration's functional unique index (one preferred name per village),
 * switching the preferred name in one transaction, search over new names, and the review and audit rows.
 */
describe('Village names (MySQL)', () => {
  let api: IntegrationApp;
  let villageId: number;
  const tag = unique();

  beforeAll(async () => {
    api = await startApp();
    const res = await api
      .http()
      .post('/api/v1/villages')
      .set('Authorization', await api.auth('contributor'))
      .send({ currentName: `قرية الأسماء ${tag}`, englishName: `Names ${tag}`, governorateId: 2 })
      .expect(201);
    villageId = res.body.id;
  });
  afterAll(async () => {
    const admin = await api.auth('admin');
    const names = await api.sql<{ id: number }>('SELECT id FROM village_name WHERE village_id = ?', [villageId]);
    // The preferred name cannot be deleted through the API; the village delete removes the rest with it.
    for (const { id } of names) await api.http().delete(`/api/v1/village-names/${id}`).set('Authorization', admin);
    await api.http().delete(`/api/v1/villages/${villageId}`).set('Authorization', admin).expect(204);
    await api.close();
  });

  it('the migration added the functional unique index for the preferred name', async () => {
    const rows = await api.sql<{ INDEX_NAME: string; NON_UNIQUE: number | string }>(
      `SELECT INDEX_NAME, NON_UNIQUE FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'village_name' AND INDEX_NAME = 'uq_vn_one_preferred'`,
    );
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].NON_UNIQUE)).toBe(0);
  });

  it('the database itself refuses a second preferred name for a village', async () => {
    await api.sql(`INSERT INTO village_name (village_id, ar_name, name_type, is_preferred) VALUES (?, 'أول', 'current', 1)`, [villageId]);
    await expect(
      api.sql(`INSERT INTO village_name (village_id, ar_name, name_type, is_preferred) VALUES (?, 'ثان', 'current', 1)`, [villageId]),
    ).rejects.toThrow(/Duplicate entry/);
  });

  it('adds an alternative spelling that search finds at once, with its review and audit rows', async () => {
    const res = await api
      .http()
      .post(`/api/v1/villages/${villageId}/names`)
      .set('Authorization', await api.auth('contributor'))
      .send({ arName: `اسم بديل ${tag}`, engName: `Spelling${tag}`, nameType: 'alternative' })
      .expect(201);
    expect(res.body).toMatchObject({ village_id: villageId, name_type: 'alternative', is_preferred: false });

    const found = await api.http().get(`/api/v1/villages?search=${encodeURIComponent(`spelling${tag}`)}`).expect(200);
    expect(found.body.data.map((v: { id: number }) => v.id)).toEqual([villageId]);

    const [review] = await api.sql<{ status: string }>("SELECT status FROM verification WHERE entity_type = 'village-name' AND entity_id = ?", [res.body.id]);
    expect(review.status).toBe('pending');
    const audit = await api.sql<{ action: string }>("SELECT action FROM audit_logs WHERE entity_type = 'village-name' AND entity_id = ?", [res.body.id]);
    expect(audit.map((a) => a.action)).toEqual(['create']);
  });

  it('a historical name needs a source, and a preferred name must be current (400)', async () => {
    const auth = await api.auth('contributor');
    await api.http().post(`/api/v1/villages/${villageId}/names`).set('Authorization', auth).send({ arName: 'قديم', nameType: 'historical' }).expect(400);
    await api.http().post(`/api/v1/villages/${villageId}/names`).set('Authorization', auth).send({ arName: 'قديم', nameType: 'historical', sourceId: 1, isPreferred: true }).expect(400);
    await api.http().post(`/api/v1/villages/${villageId}/names`).set('Authorization', auth).send({ arName: `قديم ${tag}`, nameType: 'historical', sourceId: 1, meaning: 'من دفتر 1596' }).expect(201);
  });

  it('switching the preferred name moves the flag in one step; the preferred name cannot be deleted', async () => {
    const editor = await api.auth('editor');
    const created = await api
      .http()
      .post(`/api/v1/villages/${villageId}/names`)
      .set('Authorization', editor)
      .send({ arName: `الاسم الجديد ${tag}`, nameType: 'current', isPreferred: true })
      .expect(201);

    const preferred = await api.sql<{ id: number }>('SELECT id FROM village_name WHERE village_id = ? AND is_preferred = 1', [villageId]);
    expect(preferred.map((p) => p.id)).toEqual([created.body.id]);

    const blocked = await api.http().delete(`/api/v1/village-names/${created.body.id}`).set('Authorization', await api.auth('admin')).expect(409);
    expect(blocked.body.error).toBe('NAME_IS_PREFERRED');
  });

  it('only admins delete, and contributors cannot edit (403)', async () => {
    const res = await api
      .http()
      .post(`/api/v1/villages/${villageId}/names`)
      .set('Authorization', await api.auth('contributor'))
      .send({ arName: `للحذف ${tag}`, nameType: 'transliteration', engName: `Del ${tag}` })
      .expect(201);
    await api.http().patch(`/api/v1/village-names/${res.body.id}`).set('Authorization', await api.auth('contributor')).send({ engName: 'x' }).expect(403);
    await api.http().delete(`/api/v1/village-names/${res.body.id}`).set('Authorization', await api.auth('editor')).expect(403);
    await api.http().delete(`/api/v1/village-names/${res.body.id}`).set('Authorization', await api.auth('admin')).expect(204);
    await api.http().get(`/api/v1/village-names/${res.body.id}`).expect(404);
  });
});
