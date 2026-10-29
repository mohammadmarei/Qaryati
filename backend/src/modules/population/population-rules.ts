import type { ErrorDetail } from '../../common';

/**
 * Validation and consistency rules for population records (ADR-0005).
 * Pure functions, so the rules can be tested without a database or Nest.
 */

/** Earliest year we accept: before this there are no reliable village figures. */
export const MIN_REFERENCE_YEAR = 1800;

/** Upper sanity bound; far above any Palestinian village, it catches typos like an extra digit. */
export const MAX_POPULATION = 1_000_000;

/** 0 is allowed on purpose: a depopulated village has a real, documented population of zero. */
export const MIN_POPULATION = 0;

export const currentYear = (now: Date = new Date()): number =>
  now.getUTCFullYear();

/** A reference year cannot lie in the future. The lower bound is enforced by the DTO. */
export function checkYearNotInFuture(
  year: number,
  now: Date = new Date(),
): ErrorDetail | null {
  const max = currentYear(now);
  return year > max
    ? {
        field: 'referenceYear',
        messages: [`referenceYear must not be greater than ${max}`],
      }
    : null;
}

/** Normalizes a free-text figure type, e.g. ` Census ` becomes `census`, so duplicates are detected reliably. */
export function normalizeFigureType(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined || value === null) return value;
  return value.trim().toLowerCase();
}

/** Key identifying a "same year, same kind of figure" group, used to flag disagreeing sources. */
export const conflictKey = (year: number, figureType: string | null): string =>
  `${year}|${figureType ?? ''}`;
