import type { ErrorDetail } from '../../common';

/**
 * Validation and consistency rules of the history-heritage module (ADR-0010).
 * Pure functions, so the rules can be tested without a database or Nest.
 */

/** `YYYY-MM-DD`. The DTO checks the shape; `checkEventDate` checks that the day exists and is not in the future. */
export const EVENT_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const EVENT_DATE_MESSAGE = 'eventDate must be a date written as YYYY-MM-DD';

/** MySQL `DATE` starts at year 1000; older events are kept undated and described in the text. */
export const MIN_EVENT_YEAR = 1000;

/** `archaeological_site`, `religious_site`, `natural_heritage`: lowercase words joined by underscores, as in the seed data. */
export const LANDMARK_TYPE_PATTERN = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
export const LANDMARK_TYPE_MESSAGE =
  'type must be lowercase words joined by underscores, e.g. "religious_site" or "historic_building"';

/** An absolute http(s) URL, or a path on this server such as `/uploads/landmarks/battir.jpg`. */
export const IMAGE_URL_PATTERN = /^(https?:\/\/[^\s]+|\/[^\s]+)$/;
export const IMAGE_URL_MESSAGE =
  'imageUrl must be an http(s) URL or a path starting with "/", e.g. "/uploads/landmarks/battir.jpg"';

/** Collapses runs of whitespace and trims, so `"  محطة   القطار "` is stored as `"محطة القطار"`. */
export function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Like `normalizeText`, but an empty or missing value becomes `null` ("not documented", ADR-0008). */
export function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const text = normalizeText(value);
  return text === '' ? null : text;
}

/** Long descriptions keep their paragraphs: only the ends are trimmed. Empty becomes `null`. */
export function normalizeDescription(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const text = value.trim();
  return text === '' ? null : text;
}

/** ` Religious_Site ` becomes `religious_site`, so the same kind of landmark is always written the same way. */
export function normalizeLandmarkType(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const text = value.trim().toLowerCase();
  return text === '' ? null : text;
}

/** Today's date as `YYYY-MM-DD` in UTC. */
export const today = (now: Date = new Date()): string => now.toISOString().slice(0, 10);

/**
 * A stored event date must be a real calendar day (no 2023-02-30), from year 1000, and not after today.
 * Returns a field-level error, or `null` when the date is acceptable or absent.
 */
export function checkEventDate(date: string | null, now: Date = new Date()): ErrorDetail | null {
  if (date === null) return null;
  const error = (message: string): ErrorDetail => ({ field: 'eventDate', messages: [message] });

  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    return error(`eventDate ${date} is not a real calendar day`);
  }
  if (parsed.getUTCFullYear() < MIN_EVENT_YEAR) {
    return error(`eventDate must be in year ${MIN_EVENT_YEAR} or later; describe older events in the text`);
  }
  if (date > today(now)) return error('eventDate must not be in the future');
  return null;
}

/** `%` and `_` typed by a user must match literally in LIKE. */
export const escapeLike = (value: string): string => value.replace(/[\\%_]/g, (c) => `\\${c}`);

/** class-transformer hook: `" Religious_Site "` arrives as `"religious_site"`, so the type pattern checks the normalized value. */
export const toLowerTrimmed = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/**
 * Kinds of cultural characteristic (course spec, section 4). The database checks the same list
 * (constraint chk_cp_category).
 */
export const CULTURAL_CATEGORIES = ['craft', 'food', 'agricultural-practice', 'custom', 'music-dance', 'dress', 'other'] as const;
export type CulturalCategory = (typeof CULTURAL_CATEGORIES)[number];
