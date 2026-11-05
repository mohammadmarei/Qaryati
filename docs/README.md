# Qaryati documentation

Everything written about the system, in one place. Start with the architecture document, then the
decision records for the reasons behind each choice, then the API pages for the details.

## Design

| Document | What it answers |
|---|---|
| [Architecture](architecture/README.md) | How the system is built: context, Docker runtime, modules and their boundaries, layers, request lifecycle, error format, external integration, dependency rules, current state |
| [Database design (ERD)](database/README.md) | Which tables exist, how they relate, what happens on delete, which constraints are still missing |
| [Performance report](performance/README.md) | What was slow under load, why, what changed, and the numbers before and after |

## Architecture Decision Records

Each record gives the context, the options considered, the decision and its consequences.

| ADR | Decision | Area |
|---|---|---|
| [0001](adr/0001-backend-stack-nestjs-typescript.md) | Backend stack: NestJS with TypeScript | Platform |
| [0002](adr/0002-modular-monolith-with-layered-feature-modules.md) | Modular monolith with layered feature modules | Architecture |
| [0003](adr/0003-mysql-with-typeorm-and-migrations.md) | MySQL with TypeORM, a base schema script plus migrations, raw SQL for selected queries | Database |
| [0004](adr/0004-permission-policy-and-verification-workflow.md) | One permission policy for every resource; review workflow `pending` → `verified` / `rejected` | Security, data quality |
| [0005](adr/0005-authentication-jwt-scrypt-rate-limiting.md) | JWT access tokens, scrypt password hashing, rate limiting, CORS | Security |
| [0006](adr/0006-audit-log-in-the-same-transaction.md) | Audit log written in the same transaction, changed fields only, secrets redacted | Data quality |
| [0007](adr/0007-external-geo-provider-port-adapter.md) | Open-Meteo behind a port, with timeout, retry, circuit breaker and cache | Integration |
| [0008](adr/0008-conflicting-and-incomplete-data.md) | Keep every value with its source, flag disagreements, never invent missing values | Data quality |
| [0009](adr/0009-population-records.md) | Validation and consistency rules for population figures | Population |
| [0010](adr/0010-history-heritage-events-and-landmarks.md) | Dated timeline, conflicting dates flagged, one landmark record per place | History and heritage |
| [0011](adr/0011-performance-search-and-village-profile.md) | Single-query FULLTEXT search and a cached village profile endpoint | Performance |

## API

| Document | Content |
|---|---|
| [OpenAPI file](api/openapi.yaml) | Every endpoint with schemas, examples, auth and error responses (OpenAPI 3.0.3) |
| [API-Dog guide](api/api-dog.md) | Importing the OpenAPI file into API-Dog, environments and auth |
| [API conventions](api-conventions.md) | Naming, response envelope, error codes, pagination (in Arabic) |
| [Auth and users](api/auth-users.md) | Register, login, tokens, user and role management |
| [Villages](api/villages.md) | List and search, details, names, profile, create, edit, delete, publishing minimum |
| [Geography](api/geography.md) | Coordinates, elevation, land area, nearby villages, elevation suggestions |
| [History and heritage](api/history-heritage.md) | Timeline events and landmarks |
| [Sources, verification and permissions](api/sources-provenance.md) | Sources, review queue, permission matrix |
| [Audit log](api/audit-log.md) | Change history: who, what, when, old and new value |
| [Data quality](api/data-quality.md) | Conflicts, plausibility checks, missing data |
| [Geo (external map service)](api/geo.md) | Place search, elevation, provider status, resilience settings |

Population and economy-and-facilities endpoints are described in the OpenAPI file; the population rules are
in [ADR-0009](adr/0009-population-records.md).

## Operations and testing

| Document | Content |
|---|---|
| [Project README](../README.md) | Getting started with Docker, configuration, tests, course requirements |
| [Load tests](../perf/README.md) | k6 scripts, the large synthetic seed and how to reproduce the measurements |
