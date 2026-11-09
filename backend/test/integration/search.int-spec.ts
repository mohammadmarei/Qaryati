import { startApp, unique, type IntegrationApp } from './support/app';

/*
 * Village search on real MySQL (ADR-0003, ADR-0011): the migration that adds search_text and the
 * FULLTEXT ngram index, the startup fill, Arabic normalisation, and the single raw query that returns
 * the ranked page and its total with COUNT(*) OVER ().
 */
describe('Village search (MySQL)', () => {
  let api: IntegrationApp;
  const names = (body: { data: { english_name: string | null }[] }) => body.data.map((v) => v.english_name);
  const search = (q: string, extra = '') =>
    api.http().get(`/api/v1/villages?search=${encodeURIComponent(q)}${extra}`);

  beforeAll(async () => {
    api = await startApp();
  });
  afterAll(() => api.close());

  it('the migration created the column and the ngram FULLTEXT index, and startup filled every village', async () => {
    const [index] = await api.sql<{ INDEX_TYPE: string }>(
      `SELECT INDEX_TYPE FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'village' AND INDEX_NAME = 'ft_village_search'`,
    );
    expect(index.INDEX_TYPE).toBe('FULLTEXT');
    const [{ missing }] = await api.sql<{ missing: number | string }>(
      'SELECT COUNT(*) AS missing FROM village WHERE search_text IS NULL',
    );
    expect(Number(missing)).toBe(0);
  });

  it('uses the FULLTEXT index instead of scanning the table', async () => {
    const plan = await api.sql<{ type: string; key: string | null }>(
      `EXPLAIN SELECT id FROM village WHERE MATCH(search_text) AGAINST ('+"بتير"' IN BOOLEAN MODE)`,
    );
    expect(plan[0]).toMatchObject({ type: 'fulltext', key: 'ft_village_search' });
  });

  it.each([
    ['بِتّير', 'Battir'], // diacritics are ignored
    ['ارطاس', 'Artas'], // bare alef finds أرطاس (stored text is normalised)
    ['أَرطاس', 'Artas'], // hamza and a vowel mark in the term (the term is normalised too)
    ['إرطاس', 'Artas'], // another alef form
    ['بتي', 'Battir'], // part of a word
    ['SINJ', 'Sinjil'], // English, any case
    ['Gophna', 'Jifna'], // an alternative name from village_name
    ['istiya deir', 'Deir Istiya'], // every word, any order
  ])('"%s" finds %s', async (term, expected) => {
    const res = await search(term).expect(200);
    expect(names(res.body)).toContain(expected);
  });

  it('returns nothing for a name that does not exist, and 400 without a 2-letter word', async () => {
    const res = await search('شويكة').expect(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.pagination.total).toBe(0);
    await search('ب').expect(400);
  });

  it('treats boolean operators in the term as text, not as query syntax', async () => {
    const res = await search('-"sinjil" +(x*)~').expect(200);
    expect(names(res.body)).toEqual(['Sinjil']);
  });

  describe('paging, filters and sorting of a search', () => {
    const tag = unique();
    const ids: number[] = [];

    // Three villages that share a word, in two governorates, so the expected answers are known.
    beforeAll(async () => {
      const auth = await api.auth('contributor');
      for (const [letter, governorateId] of [['C', 1], ['A', 1], ['B', 2]] as const) {
        const res = await api
          .http()
          .post('/api/v1/villages')
          .set('Authorization', auth)
          .send({ currentName: `صفحة ${tag} ${letter}`, englishName: `Paging ${tag} ${letter}`, governorateId })
          .expect(201);
        ids.push(res.body.id as number);
      }
    });
    afterAll(async () => {
      const auth = await api.auth('admin');
      for (const id of ids) await api.http().delete(`/api/v1/villages/${id}`).set('Authorization', auth).expect(204);
    });

    it('takes the total from the same query, keeps pages disjoint, and still gives the total past the end', async () => {
      const first = await search(tag, '&limit=2&page=1').expect(200);
      const second = await search(tag, '&limit=2&page=2').expect(200);
      expect(first.body.pagination).toMatchObject({ total: 3, totalPages: 2 });
      expect(first.body.data).toHaveLength(2);
      expect(second.body.data).toHaveLength(1);
      const seen = [...first.body.data, ...second.body.data].map((v: { id: number }) => v.id);
      expect(new Set(seen)).toEqual(new Set(ids));

      const past = await search(tag, '&limit=2&page=9').expect(200);
      expect(past.body.data).toEqual([]);
      expect(past.body.pagination.total).toBe(3);
    });

    it('sorts by the requested column in either direction', async () => {
      const asc = await search(tag, '&sortBy=english_name&order=asc').expect(200);
      expect(names(asc.body)).toEqual([`Paging ${tag} A`, `Paging ${tag} B`, `Paging ${tag} C`]);
      const desc = await search(tag, '&sortBy=english_name&order=desc').expect(200);
      expect(names(desc.body)).toEqual([`Paging ${tag} C`, `Paging ${tag} B`, `Paging ${tag} A`]);
    });

    it('applies the governorate filter inside the search', async () => {
      const res = await search(tag, '&governorateId=2').expect(200);
      expect(names(res.body)).toEqual([`Paging ${tag} B`]);
      expect(res.body.pagination.total).toBe(1);
    });
  });

  it('a new or renamed village is searchable at once (search_text is refreshed after the write)', async () => {
    const tag = unique();
    const created = await api
      .http()
      .post('/api/v1/villages')
      .set('Authorization', await api.auth('contributor'))
      .send({ currentName: `قَرْيَة ${tag}`, englishName: `Searchable ${tag}`, governorateId: 1 })
      .expect(201);
    const id = created.body.id as number;

    try {
      expect(names((await search(`قرية ${tag}`).expect(200)).body)).toEqual([`Searchable ${tag}`]);

      await api
        .http()
        .patch(`/api/v1/villages/${id}`)
        .set('Authorization', await api.auth('editor'))
        .send({ englishName: `Renamed ${tag}` })
        .expect(200);
      expect(names((await search(`renamed ${tag}`).expect(200)).body)).toEqual([`Renamed ${tag}`]);
      expect((await search(`searchable ${tag}`).expect(200)).body.data).toEqual([]);
    } finally {
      await api.http().delete(`/api/v1/villages/${id}`).set('Authorization', await api.auth('admin')).expect(204);
    }
  });
});
