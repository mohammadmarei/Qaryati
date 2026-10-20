import type { AuditLog } from '../entities/audit-log.entity';

export interface AuditLogResponse {
  id: number;
  entityType: string;
  entityId: number;
  action: string;
  /** Who made the change; `null` for system changes or a deleted user. */
  userId: number | null;
  /** Fields that changed (for create/delete: every stored field). */
  changedFields: string[];
  oldValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  createdAt: string;
}

/** MySQL may return a JSON column as a string, depending on the driver settings. */
function json(value: unknown): Record<string, unknown> | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return JSON.parse(value) as Record<string, unknown>;
  return value as Record<string, unknown>;
}

export function toAuditLogResponse(a: AuditLog): AuditLogResponse {
  const oldValue = json(a.old_value);
  const newValue = json(a.new_value);
  return {
    id: a.id,
    entityType: a.entity_type,
    entityId: a.entity_id,
    action: a.action,
    userId: a.users_id,
    changedFields: [...new Set([...Object.keys(oldValue ?? {}), ...Object.keys(newValue ?? {})])],
    oldValue,
    newValue,
    createdAt: new Date(a.created_at).toISOString(),
  };
}
