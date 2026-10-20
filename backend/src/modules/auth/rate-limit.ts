import { SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import type { HttpSecuritySettings } from '../../core/config/configuration';

const STRICT_RATE_LIMIT = 'qaryati:strict-rate-limit';

/**
 * Applies the stricter `auth` limit (AUTH_RATE_LIMIT_MAX per window) on top of
 * the default one. Used on login and registration to slow down password guessing.
 */
export const StrictRateLimit = () => SetMetadata(STRICT_RATE_LIMIT, true);

const isStrict = (context: ExecutionContext) => Reflect.getMetadata(STRICT_RATE_LIMIT, context.getHandler()) === true;

const isHealthCheck = (context: ExecutionContext) =>
  context.getType() === 'http' && context.switchToHttp().getRequest<{ path?: string }>().path?.startsWith('/health') === true;

/**
 * Two limits per client IP, both over the same window:
 * - `default`: every endpoint except health checks (probes must never be throttled);
 * - `auth`:    only endpoints marked with `@StrictRateLimit()`.
 * RATE_LIMIT_ENABLED=false turns both off (e.g. for load tests).
 */
export function buildThrottlerOptions(http: HttpSecuritySettings): ThrottlerModuleOptions {
  const { enabled, ttlMs, limit, authLimit } = http.rateLimit;
  return {
    skipIf: (context) => !enabled || isHealthCheck(context),
    throttlers: [
      { name: 'default', ttl: ttlMs, limit },
      { name: 'auth', ttl: ttlMs, limit: authLimit, skipIf: (context) => !isStrict(context) },
    ],
  };
}
