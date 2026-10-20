/*
 * The permission layer on its own: the policy, the guard and the decorators.
 *
 * It depends only on `core` and `common`, so any module can use it without
 * depending on the rest of sources-provenance. Modules that sources-provenance
 * itself depends on (such as `audit-log`) must import from here, not from the
 * module's main index, to avoid a module cycle.
 */
export * from './permission-policy';
export * from './authenticated-user';
export { RequirePermission, CurrentUser } from './require-permission.decorator';
export { PermissionsGuard } from './permissions.guard';
