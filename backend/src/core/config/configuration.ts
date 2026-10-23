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
  migrationsRun: boolean;
}

export interface AuthSettings {
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  issuer: string;
  audience: string;
  initialAdmin?: { email: string; password: string };
}

export interface HttpSecuritySettings {
  corsOrigins: string[];
  rateLimit: {
    enabled: boolean;
    ttlMs: number;
    limit: number;
    authLimit: number;
  };
}

/** External geo provider: endpoints and resilience settings (ADR-0007). */
export interface GeoSettings {
  geocodingUrl: string;
  elevationUrl: string;
  apiKey?: string;
  timeoutMs: number;
  retries: number;
  retryDelayMs: number;
  cacheTtlMs: number;
  cacheMaxEntries: number;
  circuitThreshold: number;
  circuitCooldownMs: number;
}

export interface LoggingSettings {
  level: LogLevel;
  format: LogFormat;
}

export interface AppConfig {
  app: AppSettings;
  database: DatabaseSettings;
  logging: LoggingSettings;
  auth: AuthSettings;
  http: HttpSecuritySettings;
  geo: GeoSettings;
}

const splitList = (value: string): string[] =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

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
      migrationsRun: env.DB_MIGRATIONS_RUN,
    },
    logging: {
      level: env.LOG_LEVEL ?? (isProduction ? 'info' : isTest ? 'warn' : 'debug'),
      format: env.LOG_FORMAT ?? (isProduction ? 'json' : 'pretty'),
    },
    auth: {
      jwtSecret: env.JWT_SECRET,
      jwtExpiresInSeconds: env.JWT_EXPIRES_IN,
      issuer: 'qaryati',
      audience: 'qaryati-api',
      initialAdmin:
        env.INITIAL_ADMIN_EMAIL && env.INITIAL_ADMIN_PASSWORD
          ? { email: env.INITIAL_ADMIN_EMAIL.toLowerCase(), password: env.INITIAL_ADMIN_PASSWORD }
          : undefined,
    },
    http: {
      // No origins by default in production: browsers are blocked unless explicitly allowed.
      corsOrigins: splitList(env.CORS_ORIGINS ?? (isProduction ? '' : 'http://localhost:5173,http://localhost:8080')),
      rateLimit: {
        enabled: env.RATE_LIMIT_ENABLED,
        ttlMs: env.RATE_LIMIT_TTL * 1000,
        limit: env.RATE_LIMIT_MAX,
        authLimit: env.AUTH_RATE_LIMIT_MAX,
      },
    },
    geo: {
      geocodingUrl: env.GEO_GEOCODING_URL,
      elevationUrl: env.GEO_ELEVATION_URL,
      apiKey: env.GEO_API_KEY || undefined,
      timeoutMs: env.GEO_TIMEOUT_MS,
      retries: env.GEO_RETRIES,
      retryDelayMs: env.GEO_RETRY_DELAY_MS,
      cacheTtlMs: env.GEO_CACHE_TTL * 1000,
      cacheMaxEntries: env.GEO_CACHE_MAX_ENTRIES,
      circuitThreshold: env.GEO_CIRCUIT_THRESHOLD,
      circuitCooldownMs: env.GEO_CIRCUIT_COOLDOWN * 1000,
    },
  };
}
