import type { ErrorDetail } from '../../common';

/**
 * Rules for creating and editing villages (ADR-0008, decisions 3, 4, 7 and 9).
 * Pure functions, so they can be tested without a database or Nest.
 */

/** `record_status` values. A new village is a draft; only an editor can publish it. */
export const RECORD_STATUSES = ['draft', 'published'] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];

/** Elevation is below zero near the Dead Sea and Jericho, so a negative value is real data, not an error. */
export const MIN_ELEVATION_METERS = -500;
export const MAX_ELEVATION_METERS = 9000;
/** `land_area_dunums` is DECIMAL(10,3): up to 9,999,999.999. */
export const MAX_LAND_AREA_DUNUMS = 9_999_999.999;

/** The fields a village needs before it can be published (ADR-0008, decision 9). */
export type PublishingFields = {
  current_name: string | null;
  governorate_id: number | null;
  latitude: string | null;
  longitude: string | null;
};

/** Names of the missing fields, in the same words the API uses elsewhere (`missing` in the profile). */
export function missingForPublishing(village: PublishingFields): string[] {
  const missing: string[] = [];
  if (village.current_name === null || village.current_name.trim() === '') missing.push('currentName');
  if (village.governorate_id === null) missing.push('governorate');
  if (village.latitude === null || village.longitude === null) missing.push('coordinates');
  return missing;
}

/** Collapses runs of whitespace and trims. */
export function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Like `normalizeText`, but empty or missing becomes `null`: "not documented", never an empty string (ADR-0008, decision 7). */
export function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const text = normalizeText(value);
  return text === '' ? null : text;
}

/** Long texts keep their paragraphs: only the ends are trimmed. */
export function normalizeLongText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const text = value.trim();
  return text === '' ? null : text;
}

/** Decimal columns are strings in the entity; fixing the scale keeps what is stored equal to what the column holds. */
export const toDecimal = (value: number | null | undefined, scale: number): string | null =>
  value === undefined || value === null ? null : value.toFixed(scale);

/**
 * Latitude and longitude describe one point, so one without the other is a bad payload.
 * `lat`/`lng` are the values after the change (`undefined` or `null` = not set).
 */
export function checkCoordinatePair(
  lat: number | null | undefined,
  lng: number | null | undefined,
): ErrorDetail | null {
  const hasLat = lat !== undefined && lat !== null;
  const hasLng = lng !== undefined && lng !== null;
  if (hasLat === hasLng) return null;
  return {
    field: hasLat ? 'longitude' : 'latitude',
    messages: ['latitude and longitude must be given together'],
  };
}

/** `%` and `_` typed by a user must match literally in LIKE. */
export const escapeLike = (value: string): string => value.replace(/[\\%_]/g, (c) => `\\${c}`);

/** An image is an http(s) URL or a path on this server, never an uploaded blob. */
export const IMAGE_URL_PATTERN = /^(https?:\/\/[^\s]+|\/[^\s]+)$/;
export const IMAGE_URL_MESSAGE =
  'image must be an http(s) URL or a path starting with "/", e.g. "/uploads/villages/battir.jpg"';
