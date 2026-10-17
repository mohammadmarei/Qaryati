import { ForbiddenException, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RequestContext } from '../../../core/context/request-context';
import { getAuthenticatedUser, type RequestWithUser } from './authenticated-user';
import { can } from './permission-policy';
import { PERMISSION_KEY, type RequiredPermission } from './permission-metadata';

/**
 * Enforces `@RequirePermission`. Runs after the auth guard has set `request.user`.
 *
 * - no permission declared → allowed (public endpoint);
 * - no authenticated user  → 401 UNAUTHORIZED;
 * - roles do not allow it  → 403 FORBIDDEN.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<RequiredPermission | undefined>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;

    const user = getAuthenticatedUser(context.switchToHttp().getRequest<RequestWithUser>());
    if (!user) throw new UnauthorizedException('Authentication required');

    RequestContext.setUserId(user.id);

    if (!can(user.roles, required.resource, required.action)) {
      throw new ForbiddenException(`Your role does not allow ${required.action} on ${required.resource}`);
    }
    return true;
  }
}
