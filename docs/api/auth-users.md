# Auth and users API

Base URL: `/api/v1`. Errors use the single error format (architecture document, section 6.1).
Design decisions: [ADR-0005](../adr/0005-authentication-jwt-scrypt-rate-limiting.md).

**Sending the token:** after register or login, send `Authorization: Bearer <accessToken>` on every
request. Requests without the header are anonymous (public endpoints still work). A header with an
invalid or expired token is always rejected with `401`, even on public endpoints, so clients notice
and sign in again.

## Endpoints

| Method | Path | Who | Success |
|---|---|---|---|
| POST | `/auth/register` | anyone (stricter rate limit) | 201 |
| POST | `/auth/login` | anyone (stricter rate limit) | 200 |
| GET | `/auth/me` | any signed-in user | 200 |
| GET | `/users` | admin | 200 (paginated) |
| GET | `/users/{id}` | admin | 200 |
| POST | `/users` | admin | 201 |
| PATCH | `/users/{id}/roles` | admin | 200 |
| PATCH | `/users/{id}/status` | admin | 200 |

---

## Auth

### `POST /auth/register`
Creates a **contributor** account and signs it in. Roles cannot be chosen here; sending `roles`
fails validation.

```json
{ "email": "layla@example.com", "fullName": "Layla Haddad", "password": "olive-tree-1948" }
```

- `email`: valid email, stored lowercased. `fullName`: 2–255 characters. `password`: 8–128 characters.

### `POST /auth/login`

```json
{ "email": "layla@example.com", "password": "olive-tree-1948" }
```

Register and login both return:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs…",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "id": 2,
    "email": "layla@example.com",
    "fullName": "Layla Haddad",
    "enabled": true,
    "roles": ["contributor"],
    "createdAt": "2026-10-20T17:23:42.000Z"
  }
}
```

### `GET /auth/me`
Returns the signed-in user (same shape as `user` above). Roles and the enabled flag are always
current: an admin's changes apply to existing tokens immediately.

## Users (admin only)

### `GET /users`
`?page=1&limit=20&sort=-createdAt&q=layla&role=editor&enabled=true`

- `sort`: `email`, `fullName`, `createdAt` (prefix `-` for descending). Default `-createdAt`.
- `q`: searches email and full name (2–100 characters).

### `POST /users`
Creates an account with explicit roles.

```json
{ "email": "rami@example.com", "fullName": "Rami Khalil", "password": "reviewer-pass-1", "roles": ["reviewer"] }
```

### `PATCH /users/{id}/roles`
Replaces the user's roles: `{ "roles": ["editor", "reviewer"] }` (at least one role, no duplicates).

### `PATCH /users/{id}/status`
Enables or disables an account: `{ "enabled": false }`. A disabled user cannot sign in, and their
existing tokens stop working.

## Error codes

| Status | `error` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Invalid body or query (field details in `details`) |
| 401 | `INVALID_CREDENTIALS` | Wrong email or password (the same answer for both, on purpose) |
| 401 | `INVALID_TOKEN` | Malformed, tampered or foreign token, or the user no longer exists |
| 401 | `TOKEN_EXPIRED` | The token has expired; sign in again |
| 401 | `UNAUTHORIZED` | The endpoint needs a signed-in user and no token was sent |
| 403 | `ACCOUNT_DISABLED` | The account was disabled by an admin |
| 403 | `FORBIDDEN` | The role does not allow the action |
| 404 | `USER_NOT_FOUND` | Unknown user id |
| 409 | `USER_EMAIL_TAKEN` | An account with this email already exists |
| 422 | `LAST_ADMIN` | The change would leave no enabled admin |
| 429 | `TOO_MANY_REQUESTS` | Rate limit reached; retry after the time in the `Retry-After-*` header |

## Rate limits

Per client IP and route, over `RATE_LIMIT_TTL` seconds (default 60): `RATE_LIMIT_MAX` requests
(default 300) on every endpoint except `/health`, and `AUTH_RATE_LIMIT_MAX` (default 10) on
register and login. `RATE_LIMIT_ENABLED=false` disables both (for k6 load tests).
