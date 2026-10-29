import { normalizeForSearch, sqlNormalizeForSearch, toFulltextQuery } from './search-normalization';

describe('village search normalisation', () => {
  it('removes diacritics and tatweel so vowelled and plain spellings match', () => {
    expect(normalizeForSearch('بِتّير')).toBe(normalizeForSearch('بتير'));
    expect(normalizeForSearch('ســنجل')).toBe('سنجل');
  });

  it('unifies alef forms', () => {
    expect(normalizeForSearch('أرطاس')).toBe('ارطاس');
    expect(normalizeForSearch('إآٱ')).toBe('ااا');
  });

  it('lowercases and collapses whitespace', () => {
    expect(normalizeForSearch('  Sinjil   Village ')).toBe('sinjil village');
  });

  it('builds the same rules as nested SQL REPLACE calls', () => {
    const sql = sqlNormalizeForSearch('v.current_name');
    expect(sql.startsWith("REPLACE(")).toBe(true);
    expect(sql).toContain('LOWER(v.current_name)');
    expect(sql).toContain("'أ', 'ا'");
    expect(sql).toContain("'ّ', ''");
  });

  describe('toFulltextQuery', () => {
    it('requires every word, each as a phrase, so partial words match', () => {
      expect(toFulltextQuery('لفت')).toBe('+"لفت"');
      expect(toFulltextQuery('دير  ياسين')).toBe('+"دير" +"ياسين"');
    });

    it('normalises the term the same way as the stored text', () => {
      expect(toFulltextQuery('أَرطاس')).toBe('+"ارطاس"');
    });

    it('strips boolean operators so input cannot change the query', () => {
      expect(toFulltextQuery('-"sinjil" +(x*)~')).toBe('+"sinjil"');
    });

    it('drops one-letter words and returns null when nothing is left', () => {
      expect(toFulltextQuery('a sinjil')).toBe('+"sinjil"');
      expect(toFulltextQuery('ب')).toBeNull();
      expect(toFulltextQuery('"*"')).toBeNull();
    });
  });
});
