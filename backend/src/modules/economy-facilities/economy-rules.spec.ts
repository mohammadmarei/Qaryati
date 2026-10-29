import {
  checkCountHasSource,
  escapeLike,
  formatCount,
  normalizeFacilityType,
  normalizeOptionalText,
  normalizeText,
  parseCount,
} from './economy-rules';

describe('economy rules', () => {
  describe('normalizeText', () => {
    it('trims and collapses whitespace', () => {
      expect(normalizeText('  زراعة   الزيتون ')).toBe('زراعة الزيتون');
    });
  });

  describe('normalizeOptionalText', () => {
    it('turns empty or missing text into null (not documented)', () => {
      expect(normalizeOptionalText('   ')).toBeNull();
      expect(normalizeOptionalText(undefined)).toBeNull();
      expect(normalizeOptionalText(null)).toBeNull();
    });
    it('keeps real text, normalized', () => {
      expect(normalizeOptionalText('  Olive  farming ')).toBe('Olive farming');
    });
  });

  describe('normalizeFacilityType', () => {
    it('lowercases and trims', () => {
      expect(normalizeFacilityType(' School ')).toBe('school');
    });
    it('returns null for empty or missing values', () => {
      expect(normalizeFacilityType('  ')).toBeNull();
      expect(normalizeFacilityType(undefined)).toBeNull();
    });
  });

  describe('count conversion', () => {
    it('reads numeric text as a number', () => {
      expect(parseCount('4')).toBe(4);
      expect(parseCount(' 12 ')).toBe(12);
    });
    it('reads missing or non-numeric legacy text as unknown, never as zero', () => {
      expect(parseCount(null)).toBeNull();
      expect(parseCount('several')).toBeNull();
      expect(parseCount('2 (boys and girls)')).toBeNull();
    });
    it('writes a number back as text', () => {
      expect(formatCount(3)).toBe('3');
      expect(formatCount(null)).toBeNull();
    });
  });

  describe('checkCountHasSource', () => {
    it('refuses a count without a source (ADR-0008, decision 8)', () => {
      expect(checkCountHasSource(4, null)).toEqual({
        field: 'sourceId',
        messages: ['sourceId is required when count is given'],
      });
    });
    it('accepts a count with a source, and a facility without a count', () => {
      expect(checkCountHasSource(4, 3)).toBeNull();
      expect(checkCountHasSource(null, null)).toBeNull();
    });
  });

  describe('escapeLike', () => {
    it('makes % and _ match literally', () => {
      expect(escapeLike('50%_off')).toBe('50\\%\\_off');
    });
  });
});
