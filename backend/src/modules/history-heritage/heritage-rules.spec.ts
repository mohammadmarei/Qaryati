import {
  checkEventDate,
  escapeLike,
  IMAGE_URL_PATTERN,
  LANDMARK_TYPE_PATTERN,
  normalizeDescription,
  normalizeLandmarkType,
  normalizeOptionalText,
  normalizeText,
  today,
} from './heritage-rules';

describe('heritage rules', () => {
  const now = new Date('2026-10-29T12:00:00Z');

  describe('checkEventDate', () => {
    it('accepts no date and a real past day', () => {
      expect(checkEventDate(null, now)).toBeNull();
      expect(checkEventDate('1948-05-15', now)).toBeNull();
      expect(checkEventDate('2026-10-29', now)).toBeNull();
    });

    it('rejects a day that does not exist', () => {
      expect(checkEventDate('2023-02-30', now)).toEqual({
        field: 'eventDate',
        messages: ['eventDate 2023-02-30 is not a real calendar day'],
      });
      expect(checkEventDate('1999-13-01', now)?.field).toBe('eventDate');
    });

    it('rejects a date in the future', () => {
      expect(checkEventDate('2026-10-30', now)?.messages[0]).toMatch(/future/);
    });

    it('rejects a year before 1000, which MySQL DATE cannot store', () => {
      expect(checkEventDate('0999-12-31', now)?.messages[0]).toMatch(/year 1000/);
    });
  });

  it('today is the UTC date', () => {
    expect(today(new Date('2026-12-31T23:59:59Z'))).toBe('2026-12-31');
  });

  it('normalizes titles and names, and turns empty optional text into null', () => {
    expect(normalizeText('  محطة   القطار ')).toBe('محطة القطار');
    expect(normalizeOptionalText('   ')).toBeNull();
    expect(normalizeOptionalText(undefined)).toBeNull();
  });

  it('keeps paragraphs in descriptions and trims only the ends', () => {
    expect(normalizeDescription('  first line\n\nsecond  line ')).toBe('first line\n\nsecond  line');
    expect(normalizeDescription('')).toBeNull();
  });

  it('writes landmark types in lowercase', () => {
    expect(normalizeLandmarkType(' Religious_Site ')).toBe('religious_site');
    expect(normalizeLandmarkType(null)).toBeNull();
  });

  it('accepts snake_case landmark types only', () => {
    expect(LANDMARK_TYPE_PATTERN.test('archaeological_site')).toBe(true);
    expect(LANDMARK_TYPE_PATTERN.test('Religious Site')).toBe(false);
    expect(LANDMARK_TYPE_PATTERN.test('religious-site')).toBe(false);
  });

  it('accepts http(s) URLs and server paths as image URLs', () => {
    expect(IMAGE_URL_PATTERN.test('/uploads/landmarks/battir.jpg')).toBe(true);
    expect(IMAGE_URL_PATTERN.test('https://example.org/a.jpg')).toBe(true);
    expect(IMAGE_URL_PATTERN.test('javascript:alert(1)')).toBe(false);
    expect(IMAGE_URL_PATTERN.test('battir.jpg')).toBe(false);
  });

  it('escapes LIKE wildcards', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
  });
});
