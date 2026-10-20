import { applyDecorators, Injectable, UseGuards, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { UnauthenticatedError } from '../../common';
import { getAuthenticatedUser, type RequestWithUser } from '../sources-provenance';

@Injectable()
export class AuthenticatedGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (!getAuthenticatedUser(context.switchToHttp().getRequest<RequestWithUser>())) throw new UnauthenticatedError();
    return true;
  }
}

/**
 * Requires a signed-in caller of any role, for endpoints that are about the
 * caller rather than a resource (e.g. `GET /auth/me`). For resources, use
 * `@RequirePermission(resource, action)` instead.
 */
export const Authenticated = () => applyDecorators(UseGuards(AuthenticatedGuard));
