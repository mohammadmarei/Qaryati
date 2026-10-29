import {
  checkCoordinatePair,
  escapeLike,
  missingForPublishing,
  normalizeLongText,
  normalizeOptionalText,
  normalizeText,
  toDecimal,
} from './village-rules';

describe('village rules', () => {
  describe('missingForPublishing (ADR-0008, decision 9)', () => {
    const complete = { current_name: 'بتير', governorate_id: 3, latitude: '31.724', longitude: '35.126' };

    it('accepts a village with name, governorate and coordinates', () => {
      expect(missingForPublishing(complete)).toEqual([]);
    });

    it('lists every missing field, with the names the API uses elsewhere', () => {
      expect(missingForPublishing({ current_name: ' ', governorate_id: null, latitude: null, longitude: null })).toEqual([
        'currentName',
        'governorate',
        'coordinates',
      ]);
    });

    it('needs both coordinates, and treats 0 as a value, not as missing', () => {
      expect(missingForPublishing({ ...complete, longitude: null })).toEqual(['coordinates']);
      expect(missingForPublishing({ ...complete, latitude: '0.000000', longitude: '0.000000' })).toEqual([]);
    });
  });

  describe('checkCoordinatePair', () => {
    it('accepts both, or neither', () => {
      expect(checkCoordinatePair(31.7, 35.1)).toBeNull();
      expect(checkCoordinatePair(undefined, undefined)).toBeNull();
      expect(checkCoordinatePair(null, null)).toBeNull();
    });

    it('rejects one without the other, naming the missing one', () => {
      expect(checkCoordinatePair(31.7, undefined)?.field).toBe('longitude');
      expect(checkCoordinatePair(null, 35.1)?.field).toBe('latitude');
    });

    it('accepts 0, which is a real coordinate', () => {
      expect(checkCoordinatePair(0, 0)).toBeNull();
    });
  });

  describe('text normalisation', () => {
    it('collapses whitespace in names', () => {
      expect(normalizeText('  دير   استيا ')).toBe('دير استيا');
    });

    it('stores "not documented" as null, never as an empty string', () => {
      expect(normalizeOptionalText('   ')).toBeNull();
      expect(normalizeOptionalText(undefined)).toBeNull();
      expect(normalizeOptionalText(null)).toBeNull();
      expect(normalizeLongText('\n ')).toBeNull();
    });

    it('keeps the paragraphs of long texts', () => {
      expect(normalizeLongText(' أول\n\nثاني ')).toBe('أول\n\nثاني');
    });
  });

  it('fixes the scale of decimals and keeps null', () => {
    expect(toDecimal(31.7, 6)).toBe('31.700000');
    expect(toDecimal(0, 2)).toBe('0.00');
    expect(toDecimal(null, 2)).toBeNull();
    expect(toDecimal(undefined, 2)).toBeNull();
  });

  it('escapes LIKE wildcards', () => {
    expect(escapeLike('50%_x')).toBe('50\\%\\_x');
  });
});
