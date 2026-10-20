import { diff, REDACTED, snapshot } from './audit-snapshot';

describe('snapshot', () => {
  it('keeps columns, turns dates into ISO strings and drops loaded relations', () => {
    const row = {
      id: 3,
      title: 'Census',
      author: null,
      created_at: new Date('2026-10-01T08:00:00Z'),
      villageRelations: [{ id: 1, distance: 2 }],
      governorate: { id: 4, name: 'نابلس' },
      notLoaded: undefined,
    };
    expect(snapshot(row)).toEqual({ id: 3, title: 'Census', author: null, created_at: '2026-10-01T08:00:00.000Z' });
  });

  it('keeps arrays of plain values', () => {
    expect(snapshot({ roles: ['admin', 'editor'] })).toEqual({ roles: ['admin', 'editor'] });
  });

  it('never stores secrets', () => {
    expect(snapshot({ email: 'a@b.c', password_hash: 'scrypt$abc', refreshToken: 'x' })).toEqual({
      email: 'a@b.c',
      password_hash: REDACTED,
      refreshToken: REDACTED,
    });
  });
});

describe('diff', () => {
  it('returns only the fields that changed, before and after', () => {
    const before = { id: 1, title: 'Old', reference: null, author: 'E. Mills' };
    const after = { id: 1, title: 'New', reference: 'p. 23', author: 'E. Mills' };
    expect(diff(before, after)).toEqual({ old: { title: 'Old', reference: null }, new: { title: 'New', reference: 'p. 23' } });
  });

  it('is empty when nothing changed, including equal dates in different objects', () => {
    const at = '2026-10-01T08:00:00Z';
    expect(diff({ a: 1, d: new Date(at) }, { a: 1, d: new Date(at) })).toEqual({ old: {}, new: {} });
  });

  it('treats a field set to null and a missing field the same', () => {
    expect(diff({ a: null }, {})).toEqual({ old: {}, new: {} });
  });

  it('shows that a secret changed without storing either value', () => {
    expect(diff({ password_hash: 'one' }, { password_hash: 'two' })).toEqual({
      old: { password_hash: REDACTED },
      new: { password_hash: REDACTED },
    });
  });

  it('works with Arabic text', () => {
    expect(diff({ name: 'لفتا' }, { name: 'لِفتا' })).toEqual({ old: { name: 'لفتا' }, new: { name: 'لِفتا' } });
  });
});
