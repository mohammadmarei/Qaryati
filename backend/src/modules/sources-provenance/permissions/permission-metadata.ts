import type { Action, Resource } from './permission-policy';

/** Metadata key written by `@RequirePermission` and read by `PermissionsGuard`. */
export const PERMISSION_KEY = 'qaryati:permission';

export interface RequiredPermission {
  resource: Resource;
  action: Action;
}
