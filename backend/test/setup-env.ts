// Settings every e2e test needs regardless of which modules it loads.
// A fixed test-only secret: real deployments must set their own JWT_SECRET.
process.env.JWT_SECRET ??= 'e2e-test-secret-that-is-long-enough-0123456789';
process.env.LOG_LEVEL ??= 'error';
process.env.DB_HOST ??= 'localhost';
process.env.DB_USERNAME ??= 'test';
process.env.DB_PASSWORD ??= 'test';
process.env.DB_DATABASE ??= 'test';
