import type { ErrorDetail } from '../../common';

/**
 * Validation and consistency rules of the economy-facilities module (ADR-0009).
 * Pure functions, so the rules can be tested without a database or Nest.
 */

/** A facility count is a whole number of buildings or units: at least 1 (an absent facility is simply not listed). */
export const MIN_FACILITY_COUNT = 1;
/** Upper sanity bound; it catches typos such as an extra digit. */
export const MAX_FACILITY_COUNT = 10_000;

/** `school`, `health-clinic`, `mosque`: lowercase words joined by hyphens. */
export const FACILITY_TYPE_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const FACILITY_TYPE_MESSAGE =
  'type must be lowercase words joined by hyphens, e.g. "school" or "health-clinic"';

/** Collapses runs of whitespace and trims, so `"  زراعة   الزيتون "` is stored as `"زراعة الزيتون"`. */
export function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Like `normalizeText`, but an empty or missing value becomes `null` ("not documented", ADR-0008). */
export function normalizeOptionalText(
  value: string | null | undefined,
): string | null {
  if (value === undefined || value === null) return null;
  const text = normalizeText(value);
  return text === '' ? null : text;
}

/** ` School ` becomes `school`, so the same kind of facility is always written the same way. */
export function normalizeFacilityType(
  value: string | null | undefined,
): string | null {
  if (value === undefined || value === null) return null;
  const text = value.trim().toLowerCase();
  return text === '' ? null : text;
}

/** The base schema keeps the count as text; the API exposes a number. Non-numeric legacy text reads as unknown. */
export function parseCount(stored: string | null): number | null {
  if (stored === null) return null;
  return /^\d+$/.test(stored.trim()) ? Number(stored.trim()) : null;
}

export const formatCount = (count: number | null): string | null =>
  count === null ? null : String(count);

/**
 * ADR-0008 decision 8: numbers need a source. A facility count is a number, so a count
 * without a source is refused; a facility without a count may be saved without one.
 */
export function checkCountHasSource(
  count: number | null,
  sourceId: number | null,
): ErrorDetail | null {
  return count !== null && sourceId === null
    ? {
        field: 'sourceId',
        messages: ['sourceId is required when count is given'],
      }
    : null;
}

/** `%` and `_` typed by a user must match literally in LIKE. */
export const escapeLike = (value: string): string =>
  value.replace(/[\\%_]/g, (c) => `\\${c}`);
