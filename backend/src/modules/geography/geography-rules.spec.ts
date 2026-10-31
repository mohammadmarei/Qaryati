import {
  checkDistanceHasSource,
  conflictingPairs,
  geographyWarnings,
  missingGeography,
  pairKey,
  relationWarnings,
  straightLineKm,
  toNumber,
  trimOrNull,
  type DistanceRow,
} from './geography-rules';

const nablus = { latitude: 32.2211, longitude: 35.2544 };
const hebron = { latitude: 31.5326, longitude: 35.0998 };

const row = (id: number, a: number, b: number, km: string | null): DistanceRow => ({
  id,
  village_id: a,
  related_village_id: b,
  distance_km: km,
});

describe('geography rules', () => {
  describe('straightLineKm', () => {
    it('is about 78 km between Nablus and Hebron', () => {
      expect(straightLineKm(nablus, hebron)).toBeGreaterThan(75);
      expect(straightLineKm(nablus, hebron)).toBeLessThan(81);
    });

    it('is 0 for the same point and symmetric', () => {
      expect(straightLineKm(nablus, nablus)).toBe(0);
      expect(straightLineKm(nablus, hebron)).toBeCloseTo(straightLineKm(hebron, nablus), 9);
    });
  });

  describe('pairKey', () => {
    it('is the same for the pair in either direction', () => {
      expect(pairKey(3, 9)).toBe(pairKey(9, 3));
    });
  });

  describe('conflictingPairs (ADR-0008, decision 2)', () => {
    const never = () => false;

    it('flags a pair whose distances differ by more than 10 %, in either direction', () => {
      const rows = [row(1, 1, 2, '10.00'), row(2, 2, 1, '12.00')];
      expect(conflictingPairs(rows, never)).toEqual(new Set([pairKey(1, 2)]));
    });

    it('does not flag distances within 10 %', () => {
      expect(conflictingPairs([row(1, 1, 2, '10.00'), row(2, 1, 2, '10.90')], never).size).toBe(0);
    });

    it('does not mix different pairs', () => {
      expect(conflictingPairs([row(1, 1, 2, '10.00'), row(2, 1, 3, '30.00')], never).size).toBe(0);
    });

    it('ignores links without a distance and self-links', () => {
      expect(conflictingPairs([row(1, 1, 2, '10.00'), row(2, 1, 2, null), row(3, 4, 4, '99.00')], never).size).toBe(0);
    });

    it('is resolved when a reviewer rejects one of the values (decision 5)', () => {
      const rows = [row(1, 1, 2, '10.00'), row(2, 1, 2, '20.00')];
      expect(conflictingPairs(rows, (id) => id === 2).size).toBe(0);
    });
  });

  describe('relationWarnings (decision 4: flag, never block)', () => {
    const base = { villageId: 1, relatedVillageId: 2, from: nablus, to: hebron };

    it('accepts a road distance a little longer than the straight line', () => {
      expect(relationWarnings({ ...base, distanceKm: 95 })).toEqual([]);
    });

    it('flags a distance shorter than the straight line', () => {
      expect(relationWarnings({ ...base, distanceKm: 40 })).toEqual(['distance-shorter-than-straight-line']);
    });

    it('flags a distance more than 50 % longer than the straight line', () => {
      expect(relationWarnings({ ...base, distanceKm: 200 })).toEqual(['distance-too-long']);
    });

    it('flags a village near itself', () => {
      expect(relationWarnings({ ...base, relatedVillageId: 1, distanceKm: 5 })).toEqual(['self-relation']);
    });

    it('cannot judge without a distance or without both coordinates', () => {
      expect(relationWarnings({ ...base, distanceKm: null })).toEqual([]);
      expect(relationWarnings({ ...base, distanceKm: 40, to: null })).toEqual([]);
    });
  });

  describe('checkDistanceHasSource (decision 8)', () => {
    it('needs a source when there is a distance, even 0', () => {
      expect(checkDistanceHasSource(12.5, undefined)?.field).toBe('sourceId');
      expect(checkDistanceHasSource(0, null)?.field).toBe('sourceId');
    });

    it('accepts a distance with a source, or a link with no distance at all', () => {
      expect(checkDistanceHasSource(12.5, 3)).toBeNull();
      expect(checkDistanceHasSource(undefined, undefined)).toBeNull();
      expect(checkDistanceHasSource(null, null)).toBeNull();
    });
  });

  describe('geographyWarnings', () => {
    it('accepts coordinates inside the region and flags the ones outside', () => {
      expect(geographyWarnings(nablus)).toEqual([]);
      expect(geographyWarnings({ latitude: 48.85, longitude: 2.35 })).toEqual(['coordinates-outside-region']);
    });

    it('has nothing to say without coordinates', () => {
      expect(geographyWarnings(null)).toEqual([]);
    });
  });

  describe('missingGeography (decision 10)', () => {
    it('lists gaps, and treats 0 as a value', () => {
      expect(
        missingGeography({ latitude: null, longitude: null, elevation_meters: null, land_area_dunums: null }),
      ).toEqual(['coordinates', 'elevation', 'landArea']);
      expect(
        missingGeography({ latitude: '0.000000', longitude: '0.000000', elevation_meters: '0.00', land_area_dunums: '0.000' }),
      ).toEqual([]);
    });
  });

  it('keeps null and 0 apart when reading decimals', () => {
    expect(toNumber(null)).toBeNull();
    expect(toNumber('0.00')).toBe(0);
    expect(toNumber('12.50')).toBe(12.5);
    expect(trimOrNull('  ')).toBeNull();
    expect(trimOrNull(' قريبة ')).toBe('قريبة');
  });
});
