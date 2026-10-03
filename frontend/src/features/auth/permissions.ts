import type { Role } from '@/types'

/*
 * Role-aware UI visibility.
 *
 * This only hides controls that a role is not expected to use — it is NOT
 * access control. Every rule here must also be enforced by the backend.
 */
export const can = {
  manageUsers: (role?: Role) => role === 'admin',
  viewAuditLogs: (role?: Role) => role === 'admin',
  reviewSubmissions: (role?: Role) => role === 'admin' || role === 'editor' || role === 'reviewer',
  deleteContent: (role?: Role) => role === 'admin' || role === 'editor',
}
