import type { ErrorDetail } from '../../common';
import { isInPalestine } from '../geo-provider';

/**
 * Rules for geography data: nearby villages with distances, and the single-valued geographic facts of a
 * village (ADR-0008, decisions 2, 4 and 8). Pure functions, so they can be tested without a database or Nest.
 *
 * The thresholds are judgement calls kept in one place so they can be tuned. They match the values the
 * data-quality reports use, so a record flagged here is also the one a reviewer sees in the report.
 */

/** Two distances for the same pair of villages conflict when they differ by more than 10 %. */
export const DISTANCE_CONFLICT_RATIO = 0.1;
/** A recorded distance more than 50 % longer than the straight line is suspicious (roads bend, but not that much). */
export const DISTANCE_TOO_LONG_RATIO = 1.5;
/** Distances are rounded and coordinates approximate: differences under 0.5 km are ignored. */
export const DISTANCE_TOLERANCE_KM = 0.5;
/** A village's elevation that differs from the geo provider's by more than this is suspicious. */
export const ELEVATION_DIFFERENCE_METERS = 100;
/** Sanity bound; the whole country is about 400 km long, so a larger value is a typo. */
export const MAX_DISTANCE_KM = 500;

/** Earth radius in km, the same sphere MySQL's `ST_Distance_Sphere` uses, so both agree. */
const EARTH_RADIUS_KM = 6370.986;

export type Point = { latitude: number; longitude: number };

/** Great-circle ("straight line") distance between two points, in km. */
export function straightLineKm(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Plausibility warnings on one relation. They flag a record for review; they never block saving it (decision 4). */
export const RELATION_WARNINGS = ['self-relation', 'distance-shorter-than-straight-line', 'distance-too-long'] as const;
export type RelationWarning = (typeof RELATION_WARNINGS)[number];

export function relationWarnings(input: {
  villageId: number;
  relatedVillageId: number;
  distanceKm: number | null;
  from: Point | null;
  to: Point | null;
}): RelationWarning[] {
  if (input.villageId === input.relatedVillageId) return ['self-relation'];
  if (input.distanceKm === null || input.from === null || input.to === null) return [];
  const straight = straightLineKm(input.from, input.to);
  if (input.distanceKm < straight - DISTANCE_TOLERANCE_KM) return ['distance-shorter-than-straight-line'];
  if (input.distanceKm > straight * DISTANCE_TOO_LONG_RATIO + DISTANCE_TOLERANCE_KM) return ['distance-too-long'];
  return [];
}

/** The same pair of villages in either direction is one fact (decision 2). */
export const pairKey = (a: number, b: number): string => `${Math.min(a, b)}|${Math.max(a, b)}`;

export interface DistanceRow {
  id: number;
  village_id: number;
  related_village_id: number;
  distance_km: string | null;
}

/**
 * Pairs of villages whose recorded distances disagree by more than the ratio. Rows a reviewer rejected, and
 * rows without a distance, do not count: rejecting the wrong value resolves the conflict (decision 5).
 */
export function conflictingPairs(rows: DistanceRow[], isRejected: (id: number) => boolean): Set<string> {
  const byPair = new Map<string, number[]>();
  for (const r of rows) {
    if (r.distance_km === null || r.village_id === r.related_village_id || isRejected(r.id)) continue;
    const key = pairKey(r.village_id, r.related_village_id);
    byPair.set(key, [...(byPair.get(key) ?? []), Number(r.distance_km)]);
  }
  const conflicts = new Set<string>();
  for (const [key, values] of byPair) {
    const min = Math.min(...values);
    if (Math.max(...values) - min > DISTANCE_CONFLICT_RATIO * min) conflicts.add(key);
  }
  return conflicts;
}

/** A distance is a number, and a number needs a source (decision 8). Description alone may be saved without one. */
export function checkDistanceHasSource(
  distanceKm: number | string | null | undefined,
  sourceId: number | null | undefined,
): ErrorDetail | null {
  const hasDistance = distanceKm !== null && distanceKm !== undefined;
  const hasSource = sourceId !== null && sourceId !== undefined;
  return hasDistance && !hasSource
    ? { field: 'sourceId', messages: ['sourceId is required when distanceKm is given'] }
    : null;
}

/** Plausibility warnings on a village's coordinates (decision 4). */
export const GEOGRAPHY_WARNINGS = ['coordinates-outside-region'] as const;
export type GeographyWarning = (typeof GEOGRAPHY_WARNINGS)[number];

export function geographyWarnings(point: Point | null): GeographyWarning[] {
  return point !== null && !isInPalestine(point) ? ['coordinates-outside-region'] : [];
}

/** Gaps in a village's geography (decision 10). Same names as `missing` in the village profile. */
export function missingGeography(village: {
  latitude: unknown;
  longitude: unknown;
  elevation_meters: unknown;
  land_area_dunums: unknown;
}): ('coordinates' | 'elevation' | 'landArea')[] {
  const missing: ('coordinates' | 'elevation' | 'landArea')[] = [];
  if (village.latitude === null || village.longitude === null) missing.push('coordinates');
  if (village.elevation_meters === null) missing.push('elevation');
  if (village.land_area_dunums === null) missing.push('landArea');
  return missing;
}

/** Decimal columns arrive as strings; `null` stays `null` ("not documented"), `0` stays `0`. */
export const toNumber = (value: string | null): number | null => (value === null ? null : Number(value));

export const trimOrNull = (value: string | null | undefined): string | null => {
  if (value === undefined || value === null) return null;
  const text = value.trim();
  return text === '' ? null : text;
};
