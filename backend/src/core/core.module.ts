import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AppConfigService } from './config/app-config.service';
import { buildConfig } from './config/configuration';
import { GlobalExceptionFilter } from './errors/global-exception.filter';
import { HealthModule } from './health/health.module';
import { AppLogger } from './logging/app-logger.service';
import { createValidationPipe } from './validation/validation';

const nodeEnv = process.env.NODE_ENV ?? 'development';

/**
 * Platform services every feature module relies on: typed configuration,
 * logging, the global error format and validation, and health checks.
 * Request-id and access-log middleware are registered in `configureApp`.
 * It depends on no feature module (architecture rule 3).
 */
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // Most specific first; real environment variables always win over files.
      envFilePath: [`.env.${nodeEnv}.local`, `.env.${nodeEnv}`, '.env'],
      // Runs after the env files are loaded; throws (and stops startup) on invalid config.
      load: [() => buildConfig(process.env)],
    }),
    HealthModule,
  ],
  providers: [
    AppConfigService,
    AppLogger,
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_PIPE, useFactory: createValidationPipe },
  ],
  exports: [AppConfigService, AppLogger],
})
export class CoreModule {}
