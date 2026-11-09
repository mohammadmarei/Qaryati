import 'reflect-metadata';
import { plainToInstance, Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUrl, Max, Min, MinLength, validateSync } from 'class-validator';

export const NODE_ENVS = ['development', 'test', 'production'] as const;
export type NodeEnv = (typeof NODE_ENVS)[number];

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export const LOG_FORMATS = ['json', 'pretty'] as const;
export type LogFormat = (typeof LOG_FORMATS)[number];

// Reads the raw value: implicit conversion would already have turned the string "false" into `true`.
const toBoolean = ({ obj, key, value }: { obj: Record<string, unknown>; key: string; value: unknown }) => {
  const raw = obj[key];
  return typeof raw === 'string' ? raw.trim().toLowerCase() === 'true' : value;
};

/**
 * Every environment variable the backend reads, with its rules.
 * The app refuses to start if any of them is missing or invalid, instead
 * of failing later with an unclear database or runtime error.
 */
export class EnvironmentVariables {
  @IsIn(NODE_ENVS)
  NODE_ENV: NodeEnv = 'development';

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @IsOptional()
  @IsIn(LOG_LEVELS)
  LOG_LEVEL?: LogLevel;

  @IsOptional()
  @IsIn(LOG_FORMATS)
  LOG_FORMAT?: LogFormat;

  @IsString()
  @IsNotEmpty()
  DB_HOST!: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  DB_PORT: number = 3306;

  @IsString()
  @IsNotEmpty()
  DB_USERNAME!: string;

  @IsString()
  @IsNotEmpty()
  DB_PASSWORD!: string;

  @IsString()
  @IsNotEmpty()
  DB_DATABASE!: string;

  @Transform(toBoolean)
  @IsBoolean()
  DB_LOGGING: boolean = false;

  /** Apply pending migrations on startup (convenient for Docker; disable to run them manually). */
  @Transform(toBoolean)
  @IsBoolean()
  DB_MIGRATIONS_RUN: boolean = true;

  // --- Authentication -------------------------------------------------------

  /** HMAC secret for signing access tokens. Long and random; never committed. */
  @IsString()
  @MinLength(32, { message: 'JWT_SECRET must be at least 32 characters' })
  JWT_SECRET!: string;

  /** Access-token lifetime in seconds. */
  @IsInt()
  @Min(60)
  @Max(86400)
  JWT_EXPIRES_IN: number = 3600;

  /** Optional first administrator, created on startup only if no admin exists yet. */
  @IsOptional()
  @IsEmail()
  INITIAL_ADMIN_EMAIL?: string;

  @IsOptional()
  @IsString()
  @MinLength(12, { message: 'INITIAL_ADMIN_PASSWORD must be at least 12 characters' })
  INITIAL_ADMIN_PASSWORD?: string;

  // --- HTTP security ----------------------------------------------------------

  /** Comma-separated browser origins allowed by CORS, e.g. http://localhost:5173 */
  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

  @Transform(toBoolean)
  @IsBoolean()
  RATE_LIMIT_ENABLED: boolean = true;

  /** Window for rate limiting, in seconds. */
  @IsInt()
  @Min(1)
  RATE_LIMIT_TTL: number = 60;

  /** Requests allowed per client and window, for the API in general. */
  @IsInt()
  @Min(1)
  RATE_LIMIT_MAX: number = 300;

  /** Stricter limit for login and registration (brute-force protection). */
  @IsInt()
  @Min(1)
  AUTH_RATE_LIMIT_MAX: number = 10;

  // --- External geo provider (ADR-0007) ---------------------------------------

  /** Place search (name → coordinates). Default: Open-Meteo geocoding. */
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  GEO_GEOCODING_URL: string = 'https://geocoding-api.open-meteo.com/v1/search';

  /** Elevation for coordinates. Default: Open-Meteo elevation (Copernicus DEM, 90 m). */
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  GEO_ELEVATION_URL: string = 'https://api.open-meteo.com/v1/elevation';

  /** Optional key, only needed for the provider's commercial plan. */
  @IsOptional()
  @IsString()
  GEO_API_KEY?: string;

  /** Time limit for one call to the provider, in milliseconds. */
  @IsInt()
  @Min(100)
  @Max(30000)
  GEO_TIMEOUT_MS: number = 3000;

  /** Extra attempts after a failed call (timeouts, network errors, 429 and 5xx only). */
  @IsInt()
  @Min(0)
  @Max(5)
  GEO_RETRIES: number = 2;

  /** First retry delay in milliseconds; doubles on each attempt. */
  @IsInt()
  @Min(0)
  @Max(10000)
  GEO_RETRY_DELAY_MS: number = 200;

  /** How long successful answers are cached, in seconds (0 disables the cache). */
  @IsInt()
  @Min(0)
  GEO_CACHE_TTL: number = 86400;

  /** Most answers kept in the cache; the least recently used are dropped first. */
  @IsInt()
  @Min(1)
  GEO_CACHE_MAX_ENTRIES: number = 1000;

  /** Consecutive failed calls before the provider is skipped for a while. */
  @IsInt()
  @Min(1)
  GEO_CIRCUIT_THRESHOLD: number = 5;

  /** How long the provider is skipped after that, in seconds. */
  @IsInt()
  @Min(1)
  GEO_CIRCUIT_COOLDOWN: number = 30;
}

export function validateEnv(raw: Record<string, unknown>): EnvironmentVariables {
  // An empty variable means "not set": `.env.example` leaves optional settings empty (INITIAL_ADMIN_EMAIL=),
  // and Docker Compose passes them on as "". Without this, an optional email that is "" fails @IsEmail and
  // the app refuses to start; a required one that is "" still fails, now as missing.
  const set = Object.fromEntries(Object.entries(raw).filter(([, v]) => !(typeof v === 'string' && v.trim() === '')));
  const env = plainToInstance(EnvironmentVariables, set, { enableImplicitConversion: true });
  const errors = validateSync(env, { skipMissingProperties: false });

  if (errors.length > 0) {
    const problems = errors
      .map((e) => `  - ${e.property}: ${Object.values(e.constraints ?? {}).join('; ')}`)
      .join('\n');
    // Values are deliberately not printed: some of them are secrets.
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }

  return env;
}
