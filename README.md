# Qaryati — قريتي

**Qaryati** is a REST API for documented information about Palestinian villages: names and their
history, administrative affiliation, location and nearby villages, population over the years, historical
events and landmarks, agriculture, economy and facilities. Every fact can cite its source, goes through
review, and every change is logged.

The project is the backend for the Advanced Software Engineering course (Fall 2026). Its focus is the
engineering around the features: architecture and its decisions, data quality, security, testing,
performance under load, Docker and documentation. A React + TypeScript frontend is connected to the API:
the public site and the team dashboard read and write through it ([frontend/README.md](frontend/README.md)).

## Contents

1. [Features](#1-features)
2. [Tech stack](#2-tech-stack)
3. [Architecture](#3-architecture)
4. [Getting started with Docker](#4-getting-started-with-docker)
5. [First requests](#5-first-requests)
6. [Running the backend without Docker](#6-running-the-backend-without-docker)
7. [Configuration](#7-configuration)
8. [API overview](#8-api-overview)
9. [Roles and permissions](#9-roles-and-permissions)
10. [Data quality and provenance](#10-data-quality-and-provenance)
11. [Database](#11-database)
12. [Testing](#12-testing)
13. [Performance](#13-performance)
14. [Documentation](#14-documentation)
15. [Course requirements](#15-course-requirements)
16. [Repository structure](#16-repository-structure)
17. [Team](#17-team)

## 1. Features

- **Villages:** list with Arabic and English search (FULLTEXT `ngram` on normalised names), filters,
  sorting and pagination; details, all names (historical, alternative spellings) and their meaning, with
  one preferred name per village; create, edit and delete with a publishing minimum.
- **Whole village page in one request:** `GET /villages/{id}/profile`, cached for 30 s, with the list of
  undocumented fields.
- **Geography:** coordinates, elevation, land area, and nearby villages with distances; elevation
  suggestions from an external map service.
- **Population** as a history of figures per year, kind of figure and source; conflicting figures are
  kept side by side and flagged.
- **History and heritage:** a dated timeline (conflicting dates flagged), landmarks, and cultural
  characteristics (crafts, food, agricultural practices, customs, music and dance, dress).
- **Economy and facilities:** crops, economic activities and public facilities.
- **Sources and review:** every record can cite a source; new and changed records go to a review queue
  (`pending` → `verified` / `rejected`).
- **Audit log:** who changed what and when, with the old and new values, written in the same
  transaction as the change.
- **Data-quality reports:** conflicting values across all villages, plausibility checks and missing data.
- **External map service (Open-Meteo)** behind a port, with timeout, retries, circuit breaker and cache.
- **Security:** JWT login, scrypt password hashing, four roles with one permission policy, rate limiting,
  CORS, validation of every input, one error format.
- **Operations:** Docker Compose (MySQL 8.4 + API + optional frontend), health checks, migrations at
  startup, structured logs with a request id.

## 2. Tech stack

| Part | Choice | Decision |
|---|---|---|
| Language and framework | TypeScript, NestJS (Node.js 24) | [ADR-0001](docs/adr/0001-backend-stack-nestjs-typescript.md) |
| Structure | Modular monolith with layered feature modules | [ADR-0002](docs/adr/0002-modular-monolith-with-layered-feature-modules.md) |
| Database | MySQL 8.4 (`utf8mb4`), TypeORM, migrations, raw SQL where it matters | [ADR-0003](docs/adr/0003-mysql-with-typeorm-and-migrations.md) |
| Authentication | JWT access tokens, scrypt, rate limiting | [ADR-0005](docs/adr/0005-authentication-jwt-scrypt-rate-limiting.md) |
| External API | Open-Meteo (place search, elevation) | [ADR-0007](docs/adr/0007-external-geo-provider-port-adapter.md) |
| Tests | Jest (unit and HTTP tests), k6 (load tests) | [Performance report](docs/performance/README.md) |
| Packaging | Docker, Docker Compose | — |
| API documentation | API-Dog (published), OpenAPI 3 file, Markdown per module | [API-Dog docs](https://lah8yvw18u.apidog.io) · [guide](docs/api/api-dog.md) |
| Frontend | React, TypeScript, Vite (served by nginx in Docker) | — |

## 3. Architecture

One deployable NestJS application, split into **feature modules** with clear boundaries. Every module has
the same layers: Controller → DTO → Service → Repository → Entity. Modules talk to each other only through
the public API in their `index.ts`, and **dependency rules** keep the graph free of cycles. Only one place
uses ports and adapters: the external map service, because it is the one dependency the system does not
control.

![Modules and their dependencies](docs/architecture/diagrams/03-module-dependencies.png)

| Group | Modules |
|---|---|
| Platform | `core` (config, logging, error format, validation, health), `common` (pagination, errors, cache) |
| Identity and access | `auth`, `users` |
| Village core | `village` (identity, names, search), `governorate`, `geography` |
| Village content | `population`, `history-heritage`, `economy-facilities` |
| Data quality | `sources-provenance` (sources, review, permission policy), `audit-log`, `data-quality` |
| Integration | `geo-provider` |
| Read side | `village-profile` |

The full design — system context, Docker runtime, layers, request lifecycle, error format, external
integration and the dependency rules — is in the **[architecture document](docs/architecture/README.md)**.

## 4. Getting started with Docker

Requirements: Docker with Compose v2 (Docker Desktop on Windows/macOS).

```bash
cp .env.example .env
# In .env, set at least:
#   DB_PASSWORD=<any password>
#   JWT_SECRET=<32+ random characters>
#     node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
#   INITIAL_ADMIN_EMAIL=<your email>          (optional: first admin account)
#   INITIAL_ADMIN_PASSWORD=<12+ characters>
docker compose up --build -d
```

On the first start, MySQL loads the team schema (`qaryati schema.sql`) and the seed data
(`qaryati_seed.sql`); the backend then runs its migrations. Every seeded record is in the review queue as
`pending`.

The seed holds 14 real villages in 7 governorates (Sinjil, Deir Istiya, Battir, Artas, Beita, Aqraba, Jifna,
Biddya, Deir Sharaf, Sebastia, Aboud, Wadi Fukin, Birzeit, Al Jib) with their names, census figures from
1922 to 2017, history, landmarks, cultural practices, economy and nearby villages. Every record cites its
source: the English Wikipedia article of the village (revision noted), which cites the original censuses,
the Ottoman tax register of 1596 and the Survey of Western Palestine; UNESCO; and ARIJ. Photos are
Wikimedia Commons images, linked with their author and licence in `alt_image`.

The seed also has one account per role, **for local use and tests only**:

| Email | Password | Role |
|---|---|---|
| `admin@qaryati.test` | `admin-demo-2026` | admin |
| `editor@qaryati.test` | `editor-demo-2026` | editor |
| `reviewer@qaryati.test` | `reviewer-demo-2026` | reviewer |
| `contributor@qaryati.test` | `contributor-demo-2026` | contributor |

For any shared or deployed setup, remove these accounts and create the first admin with
`INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` instead (created at startup when no admin exists).

| Service | URL | Notes |
|---|---|---|
| Backend API | http://localhost:3000/api/v1 | All endpoints are versioned under `/api/v1` |
| Health checks | http://localhost:3000/health | `GET /health` (process up), `GET /health/ready` (database reachable) |
| MySQL 8.4 | `localhost:3306` | Bound to localhost only; user/password from `.env` |
| Frontend (optional) | http://localhost:8080 | Start with `--profile frontend` |

Other useful commands:

```bash
docker compose --profile frontend up --build -d                       # include the UI
docker compose -f docker-compose.yml -f docker-compose.dev.yml up     # backend with hot reload
docker compose ps                                                     # status and health
docker compose logs -f backend                                        # follow backend logs
docker compose down                                                   # stop (keeps database data)
docker compose down -v                                                # stop and delete database data
```

`DB_PASSWORD` and `JWT_SECRET` have no defaults, so the stack does not start until both are set.

### Troubleshooting

- **`ports are not available ... 3306`** — a MySQL server is already running on your machine (for example
  XAMPP). Stop it, or set `MYSQL_PORT=3307` (or any free port) in `.env`. Only the host port changes; the
  backend still reaches the database inside Docker on 3306.
- **The schema or seed data did not load** — they load only when the database volume is created. Run
  `docker compose down -v` and start again (this deletes the database data).
- **`docker: command not found`** right after installing Docker Desktop — open a new terminal so it picks
  up the updated `PATH`.

## 5. First requests

Reading is public; writing needs a token.

```bash
# Search villages (Arabic or English)
curl "http://localhost:3000/api/v1/villages?search=بتير"

# The whole village page
curl "http://localhost:3000/api/v1/villages/3/profile"

# Log in (demo editor) and keep the accessToken from the answer
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"editor@qaryati.test","password":"editor-demo-2026"}'

# Use it for writes, e.g. a new source
curl -X POST http://localhost:3000/api/v1/sources \
  -H "Authorization: Bearer <accessToken>" -H "Content-Type: application/json" \
  -d '{"title":"Village Statistics, 1945","type":"census","organization":"Government of Palestine"}'
```

- `POST /auth/register` creates a **contributor** account. An admin creates editors and reviewers with
  `POST /users` or changes roles with `PATCH /users/{id}/roles`.
- For a full collection of requests, import [`docs/api/openapi.yaml`](docs/api/openapi.yaml) into API-Dog
  ([guide](docs/api/api-dog.md)).

## 6. Running the backend without Docker

Requirements: Node.js 24 (the tests need 24.9 or newer) and a MySQL 8 database.

```bash
docker compose up -d db                # only the database, in Docker
cd backend
cp .env.example .env                   # set DB_PASSWORD, JWT_SECRET; DB_PORT = MYSQL_PORT of the root .env
npm ci
npm run start:dev                      # http://localhost:3000/api/v1, reloads on change
```

| Command (in `backend/`) | What it does |
|---|---|
| `npm run build` / `npm run start:prod` | Compile, then run the compiled app |
| `npm run lint` | Lint with oxlint |
| `npm run migration:run` / `migration:revert` / `migration:show` | Manage migrations by hand (they also run at startup when `DB_MIGRATIONS_RUN=true`) |

## 7. Configuration

All settings come from environment variables, validated at startup: a missing or invalid value stops the
app with a clear message. `.env.example` (Docker) and `backend/.env.example` (local) list them all.

| Variable | Default | Meaning |
|---|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` | — | Database connection (`DB_PASSWORD` required) |
| `DB_MIGRATIONS_RUN` | `true` in Docker | Run pending migrations at startup |
| `JWT_SECRET` | — | Required, 32+ characters |
| `JWT_EXPIRES_IN` | `3600` | Token lifetime in seconds |
| `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD` | — | Optional first admin |
| `CORS_ORIGINS` | `http://localhost:8080,http://localhost:5173` | Browser origins allowed to call the API |
| `RATE_LIMIT_ENABLED`, `RATE_LIMIT_TTL`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` | `true`, `60`, `300`, `10` | Requests per client and route per window; stricter for login and register |
| `LOG_LEVEL`, `LOG_FORMAT` | `info`, `json` in production | Logging |
| `GEO_*` | Open-Meteo, 3 s timeout, 2 retries, 1 day cache | External map service ([list](docs/api/geo.md#settings)) |

## 8. API overview

Base URL `http://localhost:3000/api/v1` · 88 operations · JSON with camelCase fields · lists return
`{ data, meta: { page, limit, totalItems, totalPages } }` · every error has the same shape:

```json
{ "statusCode": 400, "error": "VALIDATION_FAILED", "message": "…", "details": [{ "field": "title", "messages": ["…"] }],
  "requestId": "…", "timestamp": "…", "path": "/api/v1/sources" }
```

| Area | Endpoints | Documentation |
|---|---|---|
| Auth and users | `/auth/register`, `/auth/login`, `/auth/me`, `/users…` | [auth-users.md](docs/api/auth-users.md) |
| Villages and governorates | `/villages`, `/villages/{id}`, `/villages/{id}/names`, `/village-names/{id}`, `/villages/{id}/profile`, `/governorates` | [villages.md](docs/api/villages.md) |
| Geography | `/villages/{id}/geography`, `/villages/{id}/geography/suggestions`, `/villages/{id}/relations`, `/village-relations/{id}` | [geography.md](docs/api/geography.md) |
| Population | `/villages/{id}/population-records`, `/population-records/{id}` | [ADR-0009](docs/adr/0009-population-records.md), [OpenAPI](docs/api/openapi.yaml) |
| History and heritage | `/villages/{id}/historical-events`, `/historical-events/{id}`, `/villages/{id}/landmarks`, `/landmarks/{id}`, `/villages/{id}/cultural-practices`, `/cultural-practices/{id}` | [history-heritage.md](docs/api/history-heritage.md) |
| Economy and facilities | `/villages/{id}/economic-activities`, `/villages/{id}/facilities`, `/agricultural-products`, `/villages/{id}/agricultural-products` | [OpenAPI](docs/api/openapi.yaml) |
| Sources, review, permissions | `/sources`, `/sources/{id}/usage`, `/verifications`, `/permissions` | [sources-provenance.md](docs/api/sources-provenance.md) |
| Audit log | `/audit-logs` | [audit-log.md](docs/api/audit-log.md) |
| Data quality | `/data-quality/summary`, `/conflicts`, `/issues`, `/incomplete` | [data-quality.md](docs/api/data-quality.md) |
| External map service | `/geo/places`, `/geo/elevation`, `/geo/status` | [geo.md](docs/api/geo.md) |
| Health | `/health`, `/health/ready` (outside `/api/v1`) | — |

Every endpoint, with schemas, examples and error responses, is published on API-Dog: **[lah8yvw18u.apidog.io](https://lah8yvw18u.apidog.io)**.
The source is [`docs/api/openapi.yaml`](docs/api/openapi.yaml) (import into API-Dog: [guide](docs/api/api-dog.md)). Naming and response rules:
[api-conventions.md](docs/api-conventions.md).

## 9. Roles and permissions

One policy decides who may do what on every kind of data
([ADR-0004](docs/adr/0004-permission-policy-and-verification-workflow.md)); `GET /permissions` returns it.

| Action on village content and sources | contributor | editor | reviewer | admin |
|---|:-:|:-:|:-:|:-:|
| Read | ✓ (also anonymous) | ✓ | ✓ | ✓ |
| Create | ✓ | ✓ | | ✓ |
| Update | | ✓ | | ✓ |
| Delete | | | | ✓ |
| Verify or reject | | | ✓ | ✓ |
| Read the audit log | | | ✓ | ✓ |
| Data-quality reports | | ✓ | ✓ | ✓ |
| Manage users and roles | | | | ✓ |

No signed-in user → `401`; a role that may not act → `403`.

## 10. Data quality and provenance

Historical village data comes from many references that often disagree or have gaps. The rules
([ADR-0008](docs/adr/0008-conflicting-and-incomplete-data.md)):

- **Every fact can cite its source**; a number needs one. A source still cited cannot be deleted.
- **Review:** new and changed records are `pending` until a reviewer verifies or rejects them (a rejection
  needs a reason).
- **Conflicts are kept, not overwritten:** two sources with different populations for the same year are
  both stored and flagged `conflicting`; a reviewer decides which one to trust.
- **Missing means `null`**, never a made-up value; the village profile lists what is not documented.
- **Audit log:** every change, with who, when, and the old and new values, committed together with the
  change ([ADR-0006](docs/adr/0006-audit-log-in-the-same-transaction.md)).
- **Reports** for curators: `/data-quality/conflicts`, `/issues` (for example coordinates outside the
  region, population jumps over ten times), `/incomplete`.

## 11. Database

18 tables in MySQL 8.4, grouped by module. The **[database document](docs/database/README.md)** has the
full ERD, the relations and delete rules, and the constraints still worth adding.

![Tables grouped by module](docs/database/diagrams/02-erd-overview.png)

- The base schema comes from `qaryati schema.sql`, seed data from `qaryati_seed.sql`; every later change
  is a TypeORM migration in `backend/src/core/database/migrations`.
- Most data access uses TypeORM repositories; raw SQL (with bound parameters) is used where it is clearer
  or faster: village search, conflict detection, source usage, data-quality reports.
- `qaryati_commands.sql` has ready queries for checking the data by hand.

## 12. Testing

In `backend/`:

```bash
npm test                  # unit tests (services, rules, guards, resilience)
npm run test:e2e          # HTTP tests: the real Nest app, routes, guards, validation, error format
npm run test:integration  # the whole app on a real MySQL (needs the test database, below)
npm run test:cov          # unit tests with coverage
```

The HTTP tests (`test:e2e`) start the real application with in-memory repositories and a test sign-in, so
they need no database.

The integration tests (`test/integration`) run the complete application, as `main.ts` builds it, against a
real MySQL loaded with the team schema and seed data: migrations, raw SQL (FULLTEXT search with
`COUNT(*) OVER ()`, the conflict queries), transactions that write the review entry and the audit row with
each change, JWT sign-in with the seeded accounts, and the delete rules. They use their own database, so
your dev data is never touched:

```bash
docker compose -f docker-compose.test.yml up -d --wait   # from the repository root: a fresh test MySQL
cd backend && npm run test:integration
docker compose -f docker-compose.test.yml down           # nothing is kept (the data lives in memory)
```

Load tests use k6 ([perf/README.md](perf/README.md)).

## 13. Performance

Measured with k6 on a synthetic dataset of 20,008 villages and 160,026 population figures. Full method,
query plans and before/after numbers: **[performance report](docs/performance/README.md)**
([ADR-0011](docs/adr/0011-performance-search-and-village-profile.md)).

| Scenario | Before | After |
|---|---|---|
| Village search, p95 | 934 ms | **454 ms** |
| Village search, throughput | 24 req/s | **98 req/s** |
| Village page, average | 99 ms (8 requests) | **18 ms** (1 request) |
| Village page, throughput | 201 pages/s | **1,117 pages/s** |
| Population write, p95 | — | 31 ms at 375 writes/s |

## 14. Documentation

Everything is under [`docs/`](docs/README.md):

- [Architecture](docs/architecture/README.md) — system context, Docker runtime, modules and boundaries,
  layers, request lifecycle, error format, external integration, dependency rules
- [Database design (ERD)](docs/database/README.md)
- Architecture Decision Records:
  - [ADR-0001 — Backend stack: NestJS with TypeScript](docs/adr/0001-backend-stack-nestjs-typescript.md)
  - [ADR-0002 — Modular monolith with layered feature modules](docs/adr/0002-modular-monolith-with-layered-feature-modules.md)
  - [ADR-0003 — MySQL with TypeORM, a base schema script plus migrations, raw SQL for selected queries](docs/adr/0003-mysql-with-typeorm-and-migrations.md)
  - [ADR-0004 — Permission policy and verification workflow](docs/adr/0004-permission-policy-and-verification-workflow.md)
  - [ADR-0005 — Authentication: JWT, scrypt, rate limiting](docs/adr/0005-authentication-jwt-scrypt-rate-limiting.md)
  - [ADR-0006 — Audit log written in the same transaction](docs/adr/0006-audit-log-in-the-same-transaction.md)
  - [ADR-0007 — External geo provider behind a port, with timeout, retry, circuit breaker and cache](docs/adr/0007-external-geo-provider-port-adapter.md)
  - [ADR-0008 — Conflicting and incomplete data](docs/adr/0008-conflicting-and-incomplete-data.md)
  - [ADR-0009 — Population records](docs/adr/0009-population-records.md)
  - [ADR-0010 — History and heritage: events and landmarks](docs/adr/0010-history-heritage-events-and-landmarks.md)
  - [ADR-0011 — Performance: search and village profile](docs/adr/0011-performance-search-and-village-profile.md)
- API: [published API-Dog docs](https://lah8yvw18u.apidog.io), [OpenAPI file](docs/api/openapi.yaml), [API-Dog guide](docs/api/api-dog.md),
  [conventions](docs/api-conventions.md) and one page per area (section 8)
- [Performance report](docs/performance/README.md) and [load tests](perf/README.md)

## 15. Course requirements

| Requirement | Where |
|---|---|
| REST API under `/api/v1/…` | All routes ([section 8](#8-api-overview)); prefix set once in `core` |
| Relational database with an ORM and direct SQL examples | MySQL + TypeORM; raw SQL in village search, population conflicts, source usage, data-quality reports ([ADR-0003](docs/adr/0003-mysql-with-typeorm-and-migrations.md)) |
| Sign-in and permissions | JWT, four roles, one permission policy ([ADR-0004](docs/adr/0004-permission-policy-and-verification-workflow.md), [ADR-0005](docs/adr/0005-authentication-jwt-scrypt-rate-limiting.md)) |
| Running with Docker | `docker-compose.yml` ([section 4](#4-getting-started-with-docker)) |
| Integration with an external API | Open-Meteo with timeout, retry, circuit breaker, cache ([ADR-0007](docs/adr/0007-external-geo-provider-port-adapter.md)) |
| Load testing with k6 | [perf/](perf/README.md), [performance report](docs/performance/README.md) |
| API documentation in API-Dog | [Published API-Dog docs](https://lah8yvw18u.apidog.io), [openapi.yaml](docs/api/openapi.yaml), [API-Dog guide](docs/api/api-dog.md) |
| At least 3 ADRs | 11 ADRs ([section 14](#14-documentation)) |
| Architecture diagram | [Architecture document](docs/architecture/README.md) with 6 diagrams |
| Data quality: sources, review, conflicting and incomplete data | [Section 10](#10-data-quality-and-provenance) |

## 16. Repository structure

```text
.
├── backend/                     NestJS API
│   ├── src/
│   │   ├── core/                config, logging, error filter, database, health, migrations
│   │   ├── common/              pagination, sorting, domain errors, cache
│   │   └── modules/             one folder per feature module (controller, dto, service, repository, entities)
│   ├── test/                    HTTP (e2e) tests and test support
│   └── Dockerfile
├── frontend/                    React + TypeScript (Vite), served by nginx in Docker
├── docs/
│   ├── architecture/            architecture document and diagrams
│   ├── adr/                     Architecture Decision Records
│   ├── api/                     API pages, openapi.yaml, API-Dog guide
│   ├── database/                ERD and database notes
│   └── performance/             performance report
├── perf/                        k6 scripts, large seed, results
├── qaryati schema.sql           base schema (loaded on first start)
├── qaryati_seed.sql             seed data: 14 sourced villages (loaded on first start)
├── qaryati_commands.sql         handy queries for checking the data
├── docker-compose.yml           MySQL + backend + optional frontend
└── docker-compose.dev.yml       hot-reload override for development
```

## 17. Team

| Member | Areas |
|---|---|
| Mohammad Marei | Core platform and configuration, authentication and users, Docker, frontend and its connection to the API, village search, names and profile, history and heritage with cultural characteristics, the sourced seed data, integration tests on MySQL, performance and load tests, published API-Dog docs |
| Karam Khader | Database schema, entities and SQL scripts, villages (repository, create, edit, delete), geography, integration tests |
| Ayham Yaseen | Population, economy and facilities, API conventions, OpenAPI file and API-Dog guide |
| Anan Abu Khader | Architecture and ADRs, sources and review workflow, permission policy, audit log, external map API, conflicting and incomplete data (data-quality reports), ERD and documentation |

## License

[MIT](LICENSE)
