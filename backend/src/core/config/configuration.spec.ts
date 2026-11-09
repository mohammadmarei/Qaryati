import { buildConfig } from './configuration';

const base = {
  DB_HOST: 'db',
  DB_USERNAME: 'qaryati',
  DB_PASSWORD: 's3cretValue',
  DB_DATABASE: 'qaryati',
  JWT_SECRET: 'x'.repeat(40),
};

describe('buildConfig', () => {
  it('builds typed settings with development defaults', () => {
    const config = buildConfig(base);

    expect(config.app).toEqual({ env: 'development', port: 3000, apiPrefix: 'api/v1' });
    expect(config.database).toMatchObject({ host: 'db', port: 3306, logging: false });
    expect(config.logging).toEqual({ level: 'debug', format: 'pretty' });
  });

  it('converts numeric and boolean strings', () => {
    const config = buildConfig({ ...base, PORT: '8080', DB_PORT: '3307', DB_LOGGING: 'true' });

    expect(config.app.port).toBe(8080);
    expect(config.database.port).toBe(3307);
    expect(config.database.logging).toBe(true);
    expect(buildConfig({ ...base, DB_LOGGING: 'false' }).database.logging).toBe(false);
  });

  it('builds auth and HTTP security settings', () => {
    const config = buildConfig({ ...base, JWT_EXPIRES_IN: '900', CORS_ORIGINS: 'https://a.ps, https://b.ps', RATE_LIMIT_ENABLED: 'false' });

    expect(config.auth).toMatchObject({ jwtExpiresInSeconds: 900, initialAdmin: undefined });
    expect(config.http.corsOrigins).toEqual(['https://a.ps', 'https://b.ps']);
    expect(config.http.rateLimit.enabled).toBe(false);
  });

  it('allows no CORS origins by default in production', () => {
    expect(buildConfig({ ...base, NODE_ENV: 'production' }).http.corsOrigins).toEqual([]);
  });

  it('treats empty optional variables as not set, as .env.example and Docker Compose pass them', () => {
    const config = buildConfig({ ...base, INITIAL_ADMIN_EMAIL: '', INITIAL_ADMIN_PASSWORD: '', CORS_ORIGINS: '', LOG_LEVEL: ' ' });

    expect(config.auth.initialAdmin).toBeUndefined();
    expect(config.logging.level).toBe('debug');
  });

  it('still refuses an empty required variable, naming it', () => {
    expect(() => buildConfig({ ...base, JWT_SECRET: '' })).toThrow(/JWT_SECRET/);
    expect(() => buildConfig({ ...base, DB_PASSWORD: '  ' })).toThrow(/DB_PASSWORD/);
  });

  it('rejects a short JWT secret', () => {
    expect(() => buildConfig({ ...base, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET must be at least 32 characters/);
  });

  it('uses JSON logs at info level in production', () => {
    expect(buildConfig({ ...base, NODE_ENV: 'production' }).logging).toEqual({ level: 'info', format: 'json' });
  });

  it('fails fast and names every invalid variable without printing values', () => {
    const attempt = () => buildConfig({ ...base, DB_PASSWORD: '', NODE_ENV: 'staging', PORT: '99999' });

    expect(attempt).toThrow(/DB_PASSWORD/);
    expect(attempt).toThrow(/NODE_ENV/);
    expect(attempt).toThrow(/PORT/);
    expect(attempt).not.toThrow(/s3cretValue/);
  });
});
