/**
 * What counts as conflicting, suspicious or missing data (ADR-0008).
 * The thresholds are judgement calls, kept here so they can be tuned in one place.
 */

/** Kinds of data that can hold several values for the same fact (decision 2). */
export const CONFLICT_TYPES = ['population-record', 'historical-event', 'village-relation'] as const;
export type ConflictType = (typeof CONFLICT_TYPES)[number];

/** Plausibility checks: allowed values that look wrong and need a reviewer (decision 4). */
export const CHECKS = [
  'coordinates-outside-region',
  'population-jump',
  'distance-shorter-than-straight-line',
  'distance-too-long',
  'self-relation',
] as const;
export type CheckName = (typeof CHECKS)[number];

/** Gaps a village can have (decision 10). Same names as `missing` in the village profile. */
export const MISSING_FIELDS = ['coordinates', 'governorate', 'elevation', 'landArea', 'population', 'history'] as const;
export type MissingField = (typeof MISSING_FIELDS)[number];

/** Two distances for the same pair of villages conflict when they differ by more than 10 %. */
export const DISTANCE_CONFLICT_RATIO = 0.1;

/** A population that grows or shrinks more than ten times between two figures of the same kind is suspicious. */
export const POPULATION_JUMP_FACTOR = 10;

/** A recorded distance more than 50 % longer than the straight line is suspicious (roads bend, but not that much). */
export const DISTANCE_TOO_LONG_RATIO = 1.5;

/** Distances are rounded and coordinates approximate: differences under 0.5 km are ignored. */
export const DISTANCE_TOLERANCE_KM = 0.5;

/** `open`: more than one value is still in play (not rejected). `all`: also conflicts a reviewer has resolved. */
export const CONFLICT_STATUSES = ['open', 'all'] as const;
export type ConflictStatus = (typeof CONFLICT_STATUSES)[number];
