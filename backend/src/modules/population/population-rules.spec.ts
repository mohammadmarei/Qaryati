import {
  checkYearNotInFuture,
  conflictKey,
  currentYear,
  normalizeFigureType,
} from './population-rules';

describe('population rules', () => {
  const now = new Date('2026-10-17T12:00:00Z');

  describe('checkYearNotInFuture', () => {
    it('accepts the current year and earlier years', () => {
      expect(checkYearNotInFuture(2026, now)).toBeNull();
      expect(checkYearNotInFuture(1948, now)).toBeNull();
    });

    it('rejects a future year with a field-level message', () => {
      expect(checkYearNotInFuture(2027, now)).toEqual({
        field: 'referenceYear',
        messages: ['referenceYear must not be greater than 2026'],
      });
    });
  });

  it('reads the current year in UTC', () => {
    expect(currentYear(new Date('2026-12-31T23:59:59Z'))).toBe(2026);
  });

  describe('normalizeFigureType', () => {
    it('trims and lowercases, so duplicates are detected reliably', () => {
      expect(normalizeFigureType('  Census ')).toBe('census');
    });

    it('keeps null and undefined as they are', () => {
      expect(normalizeFigureType(null)).toBeNull();
      expect(normalizeFigureType(undefined)).toBeUndefined();
    });
  });

  it('builds the same conflict key for records of one year and kind', () => {
    expect(conflictKey(1945, 'census')).toBe('1945|census');
    expect(conflictKey(1945, null)).toBe('1945|');
  });
});
