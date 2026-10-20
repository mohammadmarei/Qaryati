import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { UnauthenticatedError } from '../../common';
import { RequestContext } from '../../core/context/request-context';
import type { RequestWithUser } from '../sources-provenance';
import { AuthService } from './auth.service';

/**
 * Global guard that identifies the caller; it never blocks anonymous requests.
 *
 * - no Authorization header       → continues anonymously (public endpoints stay public);
 * - valid `Bearer <token>`        → sets `request.user = { id, roles }`;
 * - malformed, invalid or expired → 401, even on public endpoints, so clients notice a bad token.
 *
 * Deciding whether the caller may do something is left to `PermissionsGuard`
 * (`@RequirePermission`) and `@Authenticated()`, which run after this guard.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const header = request.headers.authorization;
    if (!header) return true;

    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthenticatedError('Use the header "Authorization: Bearer <token>"', 'INVALID_TOKEN');
    }

    const account = await this.auth.authenticate(token);
    request.user = { id: account.id, roles: account.roles };
    RequestContext.setUserId(account.id);
    return true;
  }
}
