import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig, AppSettings, AuthSettings, DatabaseSettings, GeoSettings, HttpSecuritySettings, LoggingSettings } from './configuration';

/**
 * Typed, read-only access to configuration. Feature modules inject this
 * instead of reading `process.env` (architecture rule 6).
 */
@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  get app(): AppSettings {
    return this.config.get('app', { infer: true });
  }

  get database(): DatabaseSettings {
    return this.config.get('database', { infer: true });
  }

  get logging(): LoggingSettings {
    return this.config.get('logging', { infer: true });
  }

  get auth(): AuthSettings {
    return this.config.get('auth', { infer: true });
  }

  get http(): HttpSecuritySettings {
    return this.config.get('http', { infer: true });
  }

  get geo(): GeoSettings {
    return this.config.get('geo', { infer: true });
  }

  get isProduction(): boolean {
    return this.app.env === 'production';
  }
}
