// Settings every e2e test needs regardless of which modules it loads.
// A fixed test-only secret: real deployments must set their own JWT_SECRET.
process.env.JWT_SECRET ??= 'e2e-test-secret-that-is-long-enough-0123456789';
