import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppConfigService } from '../../core/config/app-config.service';
import { UsersModule } from '../users';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthenticatedGuard } from './authenticated.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';
import { buildThrottlerOptions } from './rate-limit';

/**
 * Proves who the caller is. Registers two global guards, in this order:
 * 1. ThrottlerGuard — rejects floods (429) before any work, including token checks;
 * 2. JwtAuthGuard   — turns a bearer token into `request.user` (ADR-0004 contract).
 * What the caller may do is decided later by `PermissionsGuard`.
 */
@Module({
  imports: [
    UsersModule,
    JwtModule.registerAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => {
        const { jwtSecret, jwtExpiresInSeconds, issuer, audience } = config.auth;
        return {
          secret: jwtSecret,
          // Pinned algorithm: tokens signed any other way (including "none") are rejected.
          signOptions: { algorithm: 'HS256', expiresIn: jwtExpiresInSeconds, issuer, audience },
          verifyOptions: { algorithms: ['HS256'], issuer, audience },
        };
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => buildThrottlerOptions(config.http),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthenticatedGuard,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AuthModule {}
