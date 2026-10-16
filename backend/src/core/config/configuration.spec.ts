import { buildConfig } from './configuration';

const base = {
  DB_HOST: 'db',
  DB_USERNAME: 'qaryati',
  DB_PASSWORD: 's3cretValue',
  DB_DATABASE: 'qaryati',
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
