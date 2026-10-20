# 0005. Authentication: JWT access tokens, scrypt passwords, rate limiting

## Context

The permission policy ([ADR-0004](0004-permission-policy-and-verification-workflow.md)) decides what
each role may do, but needs someone to prove *who* the caller is and which roles they hold. The
brief also asks for basic security: protected write operations, input validation, safe password
storage, and protection against abuse. The backend must stay stateless so it can scale behind a load
balancer (architecture section 3), and it will be load-tested with k6.

## Options considered

Proving identity:

1. **Server-side sessions** with a cookie — simple revocation, but needs shared session storage
   (Redis) to scale, and cookies bring CSRF handling.
2. **JWT access token** in the `Authorization: Bearer` header — stateless, no CSRF exposure.
3. JWT access token plus a **refresh token** stored in the database.

Password hashing:

1. **bcrypt** — common, but needs a native add-on (build tools in the Alpine image) and truncates
   passwords at 72 bytes.
2. **argon2** — strongest, but also a native add-on.
3. **scrypt** from Node's standard library — memory-hard, no extra dependency.

Roles in requests:

1. Trust the roles inside the token until it expires.
2. **Reload the account on each authenticated request** (one primary-key lookup plus one join).

## Decision

- **JWT access tokens (option 2)**, HS256 only (the algorithm is pinned on verify, so `alg: none`
  and other algorithms are rejected), with `iss: qaryati`, `aud: qaryati-api` and a lifetime from
  `JWT_EXPIRES_IN` (default 1 hour). `JWT_SECRET` is required, at least 32 characters, and has no
  default anywhere, including Docker Compose.
- **scrypt** (N=16384, r=8, p=1, 16-byte salt, 64-byte key), stored as
  `scrypt$N$r$p$salt$key` so the parameters can be raised later without breaking existing hashes.
  Comparison is constant-time. bcrypt hashes (used by the team seed data, `qaryati_seed.sql`) are
  still accepted and are replaced with scrypt on the user's next successful login.
- **Account state is reloaded on every authenticated request (option 2).** Disabling a user or
  changing roles takes effect immediately, not when the token expires. This replaces the need for
  token revocation.
- The global `JwtAuthGuard` **identifies** the caller but never blocks anonymous requests: no header
  → anonymous; a valid token → `request.user = { id, roles }` (the ADR-0004 contract); an invalid or
  expired token → `401 INVALID_TOKEN` / `401 TOKEN_EXPIRED`, even on public endpoints.
  `@RequirePermission` and `@Authenticated()` decide access afterwards.
- **Login does not reveal which emails exist:** an unknown email and a wrong password give the same
  `401 INVALID_CREDENTIALS`, and an unknown email still runs one scrypt hash so the timing matches.
  `403 ACCOUNT_DISABLED` is only returned after a correct password.
- **Self-registration always creates a `contributor`.** Only admins assign roles
  (`/api/v1/users`). The system always keeps at least one enabled admin (`422 LAST_ADMIN`). The first
  admin is created at startup from `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` when none exists.
- **Rate limiting** per client IP and route: a default limit (`RATE_LIMIT_MAX`, 300 per minute) on
  every endpoint except health checks, and a stricter one (`AUTH_RATE_LIMIT_MAX`, 10 per minute) on
  login and registration. `RATE_LIMIT_ENABLED=false` turns it off for load tests.
- **CORS** allows only the origins in `CORS_ORIGINS` (none by default in production), without
  credentials, since tokens travel in a header.

## Rationale

- Stateless tokens keep every backend replica interchangeable, which the scalability requirement
  and the k6 tests depend on. Reloading the account costs one indexed query per request, which is
  cheap compared to the content queries, and removes the main weakness of plain JWTs (tokens that
  stay valid after a user is disabled).
- scrypt is a recommended memory-hard password hash and needs nothing beyond Node itself, which
  keeps the Docker image small and free of native build steps.

## Consequences

- The team schema names the admin role `administrator`; the users module reads it as `admin`
  (`src/modules/users/role-names.ts`), so the policy and the API only ever use `admin`.

- No refresh tokens: clients sign in again after the token expires. Refresh tokens can be added
  later without changing the guard contract.
- The in-memory rate-limit store is per replica. With several replicas the effective limit is
  multiplied; a shared store (Redis) would be needed for exact global limits.
- Behind a reverse proxy, Express must be told to trust it (`trust proxy`) so the limit applies to
  the real client IP instead of the proxy's.
