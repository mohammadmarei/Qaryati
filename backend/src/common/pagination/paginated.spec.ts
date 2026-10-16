import { ValidationFailedError } from '../errors/domain-errors';
import { parseSort, toPaginated, toSkipTake } from './paginated';

describe('pagination helpers', () => {
  it('computes skip/take from page and limit', () => {
    expect(toSkipTake({ page: 3, limit: 20 })).toEqual({ skip: 40, take: 20 });
  });

  it('wraps results in the list envelope', () => {
    expect(toPaginated(['a', 'b'], 41, { page: 1, limit: 20 })).toEqual({
      data: ['a', 'b'],
      meta: { page: 1, limit: 20, totalItems: 41, totalPages: 3 },
    });
    expect(toPaginated([], 0, { page: 1, limit: 20 }).meta.totalPages).toBe(0);
  });
});

describe('parseSort', () => {
  const allowed = ['name', 'updatedAt'] as const;

  it('parses ascending and descending fields', () => {
    expect(parseSort('name,-updatedAt', allowed)).toEqual([
      { field: 'name', direction: 'ASC' },
      { field: 'updatedAt', direction: 'DESC' },
    ]);
  });

  it('returns the fallback when no sort is given', () => {
    expect(parseSort(undefined, allowed, [{ field: 'name', direction: 'ASC' }])).toEqual([{ field: 'name', direction: 'ASC' }]);
  });

  it('rejects fields outside the whitelist', () => {
    expect(() => parseSort('name,password', allowed)).toThrow(ValidationFailedError);
  });
});
