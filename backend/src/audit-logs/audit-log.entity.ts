/**
 * The AuditLog entity now lives in the audit-log module.
 * This re-export keeps existing imports working; it can be deleted once
 * nothing imports this path.
 */
export { AuditLog } from '../modules/audit-log/entities/audit-log.entity';
