import { startApp, unique, type IntegrationApp } from './support/app';

/*
 * Cultural characteristics on real MySQL: the migration that creates the table with its CHECK constraint,
 * the API with review and audit rows, the village profile section, and the rules that protect a village or
 * a source that still has practices.
 */
describe('Cultural practices (MySQL)', () => {
  let api: IntegrationApp;
  let villageId: number;
  const tag = unique();

  beforeAll(async () => {
    api = await startApp();
    const res = await api
      .http()
      .post('/api/v1/villages')
      .set('Authorization', await api.auth('contributor'))
      .send({ currentName: `قرية التراث ${tag}`, governorateId: 4 })
      .expect(201);
    villageId = res.body.id;
  });
  afterAll(async () => {
    const admin = await api.auth('admin');
    const rows = await api.sql<{ id: number }>('SELECT id FROM cultural_practices WHERE village_id = ?', [villageId]);
    for (const { id } of rows) await api.http().delete(`/api/v1/cultural-practices/${id}`).set('Authorization', admin);
    await api.http().delete(`/api/v1/villages/${villageId}`).set('Authorization', admin).expect(204);
    await api.close();
  });

  it('the migration created the table, and the database checks the category too', async () => {
    const [table] = await api.sql<{ n: number | string }>(
      "SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cultural_practices'",
    );
    expect(Number(table.n)).toBe(1);
    await expect(
      api.sql("INSERT INTO cultural_practices (village_id, category, name_ar) VALUES (?, 'weapons', 'x')", [villageId]),
    ).rejects.toThrow(/chk_cp_category/);
  });

  it('adds a craft and a food with review and audit rows, lists them by category, and shows them in the profile', async () => {
    const contributor = await api.auth('contributor');
    const craft = await api
      .http()
      .post(`/api/v1/villages/${villageId}/cultural-practices`)
      .set('Authorization', contributor)
      .send({ category: 'craft', nameAr: 'التطريز الفلاحي', nameEng: 'Palestinian embroidery', sourceId: 1 })
      .expect(201);
    await api
      .http()
      .post(`/api/v1/villages/${villageId}/cultural-practices`)
      .set('Authorization', contributor)
      .send({ category: 'food', nameAr: 'المسخن', descriptionAr: 'خبز الطابون مع الدجاج والبصل والسماق وزيت الزيتون.' })
      .expect(201);

    const [review] = await api.sql<{ status: string }>("SELECT status FROM verification WHERE entity_type = 'cultural-practice' AND entity_id = ?", [craft.body.id]);
    expect(review.status).toBe('pending');
    const audit = await api.sql<{ action: string }>("SELECT action FROM audit_logs WHERE entity_type = 'cultural-practice' AND entity_id = ?", [craft.body.id]);
    expect(audit.map((a) => a.action)).toEqual(['create']);

    const foods = await api.http().get(`/api/v1/villages/${villageId}/cultural-practices?category=food`).expect(200);
    expect(foods.body.data.map((p: { nameAr: string }) => p.nameAr)).toEqual(['المسخن']);

    const profile = await api.http().get(`/api/v1/villages/${villageId}/profile`).set('Cache-Control', 'no-cache').expect(200);
    expect(profile.body.culturalPractices.meta.totalItems).toBe(2);
  });

  it('refuses an unknown category (400) and the same practice twice (409)', async () => {
    const auth = await api.auth('contributor');
    await api.http().post(`/api/v1/villages/${villageId}/cultural-practices`).set('Authorization', auth).send({ category: 'weapons', nameAr: 'x' }).expect(400);
    const dup = await api.http().post(`/api/v1/villages/${villageId}/cultural-practices`).set('Authorization', auth).send({ category: 'food', nameAr: 'المسخن' }).expect(409);
    expect(dup.body.error).toBe('CULTURAL_PRACTICE_DUPLICATE');
  });

  it('a village with practices cannot be deleted, and a source cited by one counts as used', async () => {
    const blocked = await api.http().delete(`/api/v1/villages/${villageId}`).set('Authorization', await api.auth('admin')).expect(409);
    expect(blocked.body.message).toMatch(/culturalPractices/);
    const usage = await api.http().get('/api/v1/sources/1/usage').expect(200);
    expect(usage.body.usedBy['cultural-practice']).toBeGreaterThanOrEqual(1);
  });

  it('editors edit, contributors cannot, only admins delete', async () => {
    const [{ id }] = await api.sql<{ id: number }>("SELECT id FROM cultural_practices WHERE village_id = ? AND category = 'food'", [villageId]);
    await api.http().patch(`/api/v1/cultural-practices/${id}`).set('Authorization', await api.auth('contributor')).send({ nameEng: 'x' }).expect(403);
    const edited = await api.http().patch(`/api/v1/cultural-practices/${id}`).set('Authorization', await api.auth('editor')).send({ nameEng: 'Musakhan' }).expect(200);
    expect(edited.body.nameEng).toBe('Musakhan');
    await api.http().delete(`/api/v1/cultural-practices/${id}`).set('Authorization', await api.auth('editor')).expect(403);
  });
});
