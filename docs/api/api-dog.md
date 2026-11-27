# API-Dog: one project for the whole API

Owner: person 3 · branch `feature/api-docs`.

**Published documentation: [lah8yvw18u.apidog.io](https://lah8yvw18u.apidog.io)** (public, no sign-in).

All endpoints of Qaryati are described in **one file**: [`openapi.yaml`](openapi.yaml) (OpenAPI 3.0.3).
Import it into API-Dog and the whole API appears with folders, schemas, examples, auth and error responses.
The per-module Markdown files in this folder stay as the readable explanation (rules, ADR links);
`openapi.yaml` is the machine-readable list of every route.

## 1. Import (5 minutes)

1. Open API-Dog → create a project **Qaryati API**.
2. **Settings → Import Data → OpenAPI/Swagger** → choose `docs/api/openapi.yaml`.
3. Import mode: *Smart merge* (keeps what you add by hand when you import again).
4. **Environments** → add:

   | Environment | `baseUrl` |
   |---|---|
   | local | `http://localhost:3000/api/v1` |
   | production | your deployed URL + `/api/v1` |

5. Auth: the file defines the Bearer JWT scheme `bearerAuth`. Log in once with `POST /auth/login`, copy `accessToken`
   into **Auth → Bearer Token** of the project (or into an environment variable `token`).
   Public endpoints have no lock; protected ones do.

## 2. What is inside

| Folder (tag) | Endpoints | Notes |
|---|---|---|
| Auth | 3 | register, login, me |
| Users | 5 | admin only |
| Villages | 11 | list/search, details, profile, create, update, delete; village names: add, read, edit, delete |
| Governorates | 1 | |
| Geography | 8 | location data, suggestions, nearby villages |
| Population | 5 | person 3 |
| History & Heritage | 15 | events, landmarks and cultural practices |
| Economy & Facilities | 19 | person 3: activities, facilities, agricultural products |
| Sources | 6 | |
| Verifications | 3 | review queue |
| Permissions | 1 | role matrix |
| Audit log | 2 | read-only |
| Data quality | 4 | conflicts, issues, missing data |
| Geo (external API) | 3 | wrapper around Open-Meteo |
| Health | 2 | outside `/api/v1` |

**88 operations in total**, taken from every `@Controller` in `backend/src`.

Shared pieces (reused, not repeated): `PageMeta`, `ErrorResponse`, `ErrorDetail`, `VerificationSummary`,
the parameters `page` / `limit` / `sort`, and the error responses `400 401 403 404 409 422 429 503`.
Every endpoint states who may call it (role) and lists its possible errors; request and success examples are included.

## 3. Check it against the real API (do this once after importing)

1. Start the stack: `docker compose up --build -d`.
2. In API-Dog select the `local` environment and run, in order: `POST /auth/login` → `GET /villages` →
   `GET /villages/{id}/population-records` → `GET /data-quality/summary`.
3. If a real response differs from the documented schema, **the code is right**: fix `openapi.yaml`, import again.

## 4. Known differences (documented on purpose)

- `GET /villages` and the village objects use the older shape: `pagination` (with `total`) instead of `meta`, and
  snake_case village fields (`current_name`, …). Every other list uses `{ data, meta }` and camelCase.
- `GET /governorates`, `GET /villages/{id}/names` and `GET /permissions` are not paginated.
- `/health` and `/health/ready` are outside `/api/v1` (the file sets their own server URL).

## 5. When someone adds or changes an endpoint

Add or edit it in `openapi.yaml` in the same PR (item 8 of the checklist in [`../api-conventions.md`](../api-conventions.md)),
then re-import in API-Dog.
