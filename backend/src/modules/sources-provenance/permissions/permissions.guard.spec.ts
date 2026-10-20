import 'reflect-metadata';
import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenError, UnauthenticatedError } from '../../../common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedUser } from './authenticated-user';
import type { RequiredPermission } from './permission-metadata';
import { PermissionsGuard } from './permissions.guard';

function contextFor(user: unknown): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('PermissionsGuard', () => {
  const reflector = new Reflector();
  const guard = new PermissionsGuard(reflector);
  const requires = (permission?: RequiredPermission) => jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(permission);

  afterEach(() => jest.restoreAllMocks());

  it('allows endpoints that declare no permission, even without a user', () => {
    requires(undefined);
    expect(guard.canActivate(contextFor(undefined))).toBe(true);
  });

  it('returns 401 when no authenticated user is on the request', () => {
    requires({ resource: 'source', action: 'create' });
    expect(() => guard.canActivate(contextFor(undefined))).toThrow(UnauthenticatedError);
  });

  it('returns 401 when request.user does not match the auth contract', () => {
    requires({ resource: 'source', action: 'create' });
    expect(() => guard.canActivate(contextFor({ id: '7', roles: 'admin' }))).toThrow(UnauthenticatedError);
  });

  it('returns 403 when the roles do not allow the action', () => {
    requires({ resource: 'source', action: 'delete' });
    const editor: AuthenticatedUser = { id: 7, roles: ['editor'] };
    expect(() => guard.canActivate(contextFor(editor))).toThrow(ForbiddenError);
  });

  it('allows the action when a role permits it', () => {
    requires({ resource: 'source', action: 'delete' });
    const admin: AuthenticatedUser = { id: 1, roles: ['admin'] };
    expect(guard.canActivate(contextFor(admin))).toBe(true);
  });
});
