/**
 * Kinds of change recorded in the audit log.
 *
 * - `create` / `delete`: the whole record is stored as the new / old value;
 * - `update`: only the fields that changed, before and after;
 * - `verify` / `reject`: a reviewer's decision on the record (status and notes).
 */
export const AUDIT_ACTIONS = ['create', 'update', 'delete', 'verify', 'reject'] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
