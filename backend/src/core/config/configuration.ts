import type { LogFormat, LogLevel, NodeEnv } from './env.validation';
import { validateEnv } from './env.validation';

export interface AppSettings {
  env: NodeEnv;
  port: number;
  /** Global route prefix; every endpoint lives under it except health checks. */
  apiPrefix: string;
}

export interface DatabaseSettings {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  logging: boolean;
}

export interface LoggingSettings {
  level: LogLevel;
  format: LogFormat;
}

export interface AppConfig {
  app: AppSettings;
  database: DatabaseSettings;
  logging: LoggingSettings;
}

/**
 * Builds the typed configuration from the validated environment.
 * Defaults that depend on the environment (log level/format) live here,
 * so development, test and production differ only by NODE_ENV.
 */
export function buildConfig(raw: Record<string, unknown>): AppConfig {
  const env = validateEnv(raw);
  const isProduction = env.NODE_ENV === 'production';
  const isTest = env.NODE_ENV === 'test';

  return {
    app: {
      env: env.NODE_ENV,
      port: env.PORT,
      apiPrefix: 'api/v1',
    },
    database: {
      host: env.DB_HOST,
      port: env.DB_PORT,
      username: env.DB_USERNAME,
      password: env.DB_PASSWORD,
      database: env.DB_DATABASE,
      logging: env.DB_LOGGING,
    },
    logging: {
      level: env.LOG_LEVEL ?? (isProduction ? 'info' : isTest ? 'warn' : 'debug'),
      format: env.LOG_FORMAT ?? (isProduction ? 'json' : 'pretty'),
    },
  };
}
