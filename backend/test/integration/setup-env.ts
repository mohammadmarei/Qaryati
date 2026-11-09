// Integration tests run the real application against the MySQL of docker-compose.test.yml.
// Every value can be overridden from the environment, e.g. to point at another test database.
process.env.NODE_ENV ??= 'test';
process.env.LOG_LEVEL ??= 'error';
process.env.DB_HOST ??= '127.0.0.1';
process.env.DB_PORT ??= process.env.MYSQL_TEST_PORT ?? '3307';
process.env.DB_USERNAME ??= 'qaryati_test';
process.env.DB_PASSWORD ??= 'integration-test-only';
process.env.DB_DATABASE ??= 'qaryati_test';
// Pending migrations run at startup, as in production, so the tests cover them too.
process.env.DB_MIGRATIONS_RUN ??= 'true';
process.env.JWT_SECRET ??= 'integration-test-secret-that-is-long-enough-0123456789';
// One test client sends far more requests than the per-IP limit allows; the limit has its own e2e test.
process.env.RATE_LIMIT_ENABLED ??= 'false';
// Never call the real Open-Meteo from a test: an unreachable address makes the geo calls fail fast.
process.env.GEO_GEOCODING_URL ??= 'http://127.0.0.1:9/search';
process.env.GEO_ELEVATION_URL ??= 'http://127.0.0.1:9/elevation';
process.env.GEO_RETRIES ??= '0';
