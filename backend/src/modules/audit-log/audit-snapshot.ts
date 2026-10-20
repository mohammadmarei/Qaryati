/**
 * Turns entities into the JSON stored in `audit_logs.old_value` / `new_value`.
 *
 * - only the record's own columns are kept: loaded relations (nested objects)
 *   are dropped, dates become ISO strings;
 * - secrets (passwords, tokens) are never stored: their value is replaced by
 *   `[REDACTED]`, so the log still shows that they changed.
 */
export type AuditValues = Record<string, unknown>;

export const REDACTED = '[REDACTED]';
const SECRET_FIELD = /password|secret|token/i;

type Primitive = string | number | boolean | null;

function normalise(value: unknown): Primitive | Primitive[] | undefined {
  if (value === null) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    const items = value.map(normalise);
    return items.every((v) => v === null || ['string', 'number', 'boolean'].includes(typeof v)) ? (items as Primitive[]) : undefined;
  }
  return undefined; // undefined, functions, nested entities
}

/** The record's columns as plain JSON values, with secrets redacted. */
export function snapshot(record: object): AuditValues {
  const out: AuditValues = {};
  for (const [field, raw] of Object.entries(record)) {
    const value = normalise(raw);
    if (value === undefined) continue;
    out[field] = SECRET_FIELD.test(field) ? REDACTED : value;
  }
  return out;
}

/**
 * Fields whose value differs between two versions of a record, as two objects
 * holding only those fields. Both are empty when nothing changed.
 */
export function diff(before: object, after: object): { old: AuditValues; new: AuditValues } {
  const a = snapshotRaw(before);
  const b = snapshotRaw(after);
  const result = { old: {} as AuditValues, new: {} as AuditValues };
  for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (JSON.stringify(a[field] ?? null) === JSON.stringify(b[field] ?? null)) continue;
    const secret = SECRET_FIELD.test(field);
    result.old[field] = secret ? REDACTED : (a[field] ?? null);
    result.new[field] = secret ? REDACTED : (b[field] ?? null);
  }
  return result;
}

/** Like `snapshot`, but keeps secret values so a changed secret is still detected. */
function snapshotRaw(record: object): AuditValues {
  const out: AuditValues = {};
  for (const [field, raw] of Object.entries(record)) {
    const value = normalise(raw);
    if (value !== undefined) out[field] = value;
  }
  return out;
}
