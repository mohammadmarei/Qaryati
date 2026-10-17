import { applyDecorators, createParamDecorator, SetMetadata, UseGuards, type ExecutionContext } from '@nestjs/common';
import { getAuthenticatedUser, type AuthenticatedUser, type RequestWithUser } from './authenticated-user';
import { PERMISSION_KEY, type RequiredPermission } from './permission-metadata';
import type { Action, Resource } from './permission-policy';
import { PermissionsGuard } from './permissions.guard';

/**
 * Marks an endpoint as requiring a permission from the policy and applies
 * the guard that enforces it:
 *
 *   @RequirePermission('source', 'create')
 *   @Post()
 *   create(...) {}
 *
 * No decorator means the endpoint is public (for example, reading published data).
 */
export function RequirePermission(resource: Resource, action: Action) {
  return applyDecorators(SetMetadata(PERMISSION_KEY, { resource, action } satisfies RequiredPermission), UseGuards(PermissionsGuard));
}

/** Injects the authenticated caller into a handler parameter. Only use it on guarded endpoints. */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined =>
  getAuthenticatedUser(ctx.switchToHttp().getRequest<RequestWithUser>()),
);
