import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { AppConfigService } from '../../core/config/app-config.service';
import { AppLogger } from '../../core/logging/app-logger.service';
import { UsersService } from './users.service';

/**
 * Creates the first administrator from INITIAL_ADMIN_EMAIL / INITIAL_ADMIN_PASSWORD
 * when the database has no enabled admin yet. Without it nobody could assign roles,
 * because user management is admin-only. Does nothing once an admin exists.
 */
@Injectable()
export class InitialAdminBootstrap implements OnApplicationBootstrap {
  constructor(
    private readonly config: AppConfigService,
    private readonly users: UsersService,
    private readonly logger: AppLogger,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const admin = this.config.auth.initialAdmin;
    if (!admin || (await this.users.hasActiveAdmin())) return;

    await this.users.create({ email: admin.email, fullName: 'Administrator', password: admin.password, roles: ['admin'] });
    this.logger.log(`Created initial admin account ${admin.email}`, 'InitialAdminBootstrap');
  }
}
