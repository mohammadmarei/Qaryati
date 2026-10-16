import type { INestApplication } from '@nestjs/common';
import { AppConfigService } from './config/app-config.service';
import { RequestIdMiddleware } from './context/request-id.middleware';
import { AppLogger } from './logging/app-logger.service';
import { HttpLoggerMiddleware } from './logging/http-logger.middleware';

/** Health checks stay at the root so infrastructure can probe them without knowing the API version. */
export const UNVERSIONED_ROUTES = ['health', 'health/ready'];

/**
 * Application-level setup shared by `main.ts` and the e2e tests, so tests
 * exercise exactly the same prefix, logger and lifecycle as production.
 */
export function configureApp(app: INestApplication): void {
  app.useLogger(app.get(AppLogger));

  // Registered on the app (not per route) so they run exactly once for every request,
  // including unknown routes, health checks and requests rejected by the body parser.
  // Order matters: the request id must exist before the access log starts.
  const requestId = new RequestIdMiddleware();
  const httpLogger = new HttpLoggerMiddleware();
  app.use(requestId.use.bind(requestId), httpLogger.use.bind(httpLogger));

  const config = app.get(AppConfigService);
  // Every endpoint is versioned under /api/v1.
  app.setGlobalPrefix(config.app.apiPrefix, { exclude: UNVERSIONED_ROUTES });

  // Close connections cleanly when the container receives SIGTERM (docker stop).
  app.enableShutdownHooks();
}
