# Qaryati — Architecture

> Decisions behind this design are recorded as ADRs in [`docs/adr`](../adr/).
> Diagrams are written in Mermaid so they render on GitHub and stay reviewable in pull requests;
> PNG exports (for reports and slides) are in [`diagrams/`](diagrams/).
> The tables and their relations (ERD) are in [`docs/database`](../database/README.md).

## 1. What we are building

Qaryati is an **API-centric backend** that stores structured, source-backed knowledge about Palestinian
villages: identity and names, administrative affiliation, geography, population history, history and
heritage, agriculture and local economy, and public facilities. A front end written in TypeScript with React exists as an
optional client; the backend is the product.

The architecture is driven by these quality attributes:

| Quality attribute | What it means for the design |
|---|---|
| **Modularity & clear boundaries** | One module per business capability, with explicit public APIs and a fixed dependency direction. |
| **Performance** | Read-heavy traffic (search, village details) served by indexed SQL, selected raw queries and caching. No network hops between internal components. |
| **Data quality & provenance** | Sources, verification and an audit trail are first-class modules, not afterthoughts. |
| **Security** | Every write goes through authentication, role checks and validation before reaching business logic. |
| **Testability** | Business rules live in services that can be unit-tested without HTTP or a database. |
| **Replaceable integrations** | The external geo provider sits behind an interface (port) so it can be swapped. |

## 2. System context

Who talks to the system and what it depends on.

```mermaid
flowchart LR
  visitor(["Visitor<br/>(reads public profiles)"])
  staff(["Contributor · Editor ·<br/>Reviewer · Admin"])
  tools(["API clients<br/>API-Dog · k6"])

  subgraph qaryati["Qaryati"]
    spa["Web front end<br/>TypeScript + React · optional"]
    api["Qaryati API<br/>NestJS · /api/v1"]
    db[("MySQL 8.4")]
  end

  geo["External geo provider<br/>geocoding / maps"]

  visitor --> spa
  staff --> spa
  spa -- "HTTPS · JSON" --> api
  tools -- "HTTPS · JSON" --> api
  api -- "SQL (TypeORM + raw SQL)" --> db
  api -- "HTTPS · timeout · retry · cache" --> geo
```

- Anonymous users can **read** published village information.
- Authenticated users with the right **role** can create, edit, verify or remove information
  (roles agreed by the team: `admin`, `editor`, `reviewer`, `contributor`).
- The external provider only **enriches** data (for example, coordinates or place lookup). The
  system must keep working when it is slow or down.

## 3. Runtime view (Docker Compose)

```mermaid
flowchart LR
  browser(["Browser"])
  client(["API client"])

  subgraph host["Docker host · docker compose"]
    fe["frontend<br/>nginx serving the TypeScript/React build<br/>:8080 · profile 'frontend'"]
    be["backend<br/>NestJS on Node 24<br/>:3000 · non-root · /health"]
    pg[("db<br/>mysql:8.4 · utf8mb4<br/>volume mysql-data<br/>127.0.0.1:3306")]
  end

  ext["External geo provider"]

  browser --> fe
  browser -- "/api/v1" --> be
  client --> be
  be -- "internal network :3306" --> pg
  be --> ext
```

- `backend` starts only after `db` reports healthy (`mysqladmin ping`), and exposes `GET /health` for
  its own health check.
- Configuration comes from environment variables (`.env`, never committed). The backend receives the
  connection as `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD` and `DB_DATABASE`. `DB_PASSWORD` has
  no default, so the stack refuses to start without one. The MySQL root password is generated randomly,
  because the application never uses root.
- The database port is published on `127.0.0.1` only, for local tools; containers use the internal
  network.
- The backend is **stateless** (no sessions, JWT in the request), so more replicas can be added behind
  a load balancer if load testing shows the need.

## 4. Module view

The backend is a **modular monolith** ([ADR-0002](../adr/0002-modular-monolith-with-layered-feature-modules.md)):
one deployable NestJS application, divided into feature modules that match the business capabilities
in the project brief and the team's feature branches.

```mermaid
flowchart TB
  subgraph platform["Platform · cross-cutting"]
    core["core<br/>config · logging · request id ·<br/>error format · validation · health"]
    common["common<br/>pagination · sorting ·<br/>shared DTOs · base errors"]
  end

  subgraph identity["Identity & access"]
    auth["auth<br/>login · JWT · guards ·<br/>roles · password hashing"]
    users["users<br/>users · roles · user_roles"]
  end

  subgraph village["Village core"]
    villages["villages<br/>identity · names · governorate ·<br/>search · filter · sort · paging"]
    geography["geography<br/>coordinates · nearby places ·<br/>elevation · land area"]
  end

  subgraph content["Village content"]
    population["population<br/>historical records"]
    heritage["history-heritage<br/>overview · events · landmarks"]
    economy["economy-facilities<br/>crops · activities · facilities"]
  end

  subgraph quality["Data quality"]
    provenance["sources-provenance<br/>sources · verification ·<br/>conflict rules"]
    audit["audit-log<br/>who changed what, when"]
    dq["data-quality<br/>conflicts · checks · gaps<br/>(read-only reports)"]
  end

  subgraph integration["Integration"]
    geoport["geo-provider<br/>port + adapter ·<br/>timeout · retry · cache"]
  end

  profile["village-profile<br/>read-side composition of<br/>a full village page"]

  auth --> users
  geography --> villages
  geography --> geoport
  content --> villages
  content --> provenance
  village --> provenance
  content --> audit
  village --> audit
  provenance --> audit
  dq --> geoport
  profile --> village
  profile --> content
```

Arrows mean **"depends on / calls the public service of"**. An arrow that starts or ends at a group
box applies to every module in that group. For example, every content module depends on `villages`,
`sources-provenance` and `audit-log`. Every module may also use `core`, `common` and the `auth`
guards; those edges are left out to keep the picture readable.

`data-quality` is, like `village-profile`, a read side: it reads the content, review and audit tables to
report on all villages at once, writes nothing, and no module depends on it, so it cannot create a cycle.

`sources-provenance` is depended on but **never calls back** into the content modules. Content modules
ask it whether a source exists and register their records for verification
(`entity_type`, `entity_id`). A module only registers its own records, and it has already checked
that they exist. So provenance has no reason to look up a village or a landmark itself, and no cycle
appears.

The **permission layer** (`sources-provenance/permissions`: the policy, `@RequirePermission` and its
guard) depends only on `core` and `common`, and every module may use it like the auth guards. Modules
that `sources-provenance` itself depends on, such as `audit-log`, import it from
`sources-provenance/permissions` and not from the module's main index, so no cycle appears there
either.

### 4.1 Responsibilities and ownership

| Module | Responsibility | Tables (current entities) | Branch |
|---|---|---|---|
| `core` | Typed configuration per environment, structured logging with request id, global exception filter (one error format), global validation, `/health` | — | `feature/core-config` |
| `auth` | Login, JWT issue and verify, password hashing, `@Roles()` guard, token lifetime, CORS, rate limiting | — | `feature/auth` |
| `users` | User accounts and role assignment | `users`, `roles`, `user_roles` | `feature/auth` |
| `villages` | Village identity, current/alternative/historical names and their meaning, administrative affiliation; list endpoint with filtering, search, sorting, pagination | `village`, `village_name`, `governorate` | `feature/villages` |
| `geography` | Coordinates, location description, nearby villages/cities with distance, elevation, land area | `village` (geo columns), `village_relations` | `feature/geography` |
| `population` | Population as historical records with year, value, figure type and source; validation and consistency rules | `population_records` | `feature/population` |
| `history-heritage` | Historical overview, timeline events, landmarks and heritage sites, cultural characteristics | `historical_events`, `landmarks`, `cultural_practices` | `feature/history-heritage` |
| `economy-facilities` | Crops and agricultural products, local economic activities, public facilities | `agricultural_products`, `village_agricultural_products`, `economic_activities`, `facilities` | `feature/economy-facilities` |
| `sources-provenance` | Source records, verification status, who may create/edit/verify/remove what, strategy for conflicting or incomplete data | `sources`, `verification` | `feature/sources-provenance` |
| `audit-log` | Append-only record of important changes: who, what, when, old and new value | `audit_logs` | `feature/audit-log` |
| `geo-provider` | Interface to the external geo API plus one adapter; resilience and caching | — | `feature/external-api` |
| `data-quality` | Read-only reports across all villages: conflicting values (with source, review status and who entered them), plausibility checks, missing data | — (reads content, `verification`, `audit_logs`) | `feature/sources-provenance` |
| `village-profile` | Read-only composition of a full village page from the content modules; main target for caching and query tuning | — (reads) | `feature/villages` + `feature/performance` |

## 5. Inside a module

Every feature module uses the same internal layering. Dependencies point **inwards**: HTTP knows about
services, services know about repositories, and nothing in the inner layers knows about HTTP.

```mermaid
flowchart TB
  subgraph mod["feature module (e.g. population)"]
    direction TB
    ctrl["Controller<br/>routes · status codes ·<br/>@Roles() · Swagger/API-Dog tags"]
    dto["DTOs<br/>request validation ·<br/>response shape"]
    svc["Service<br/>use cases · business rules ·<br/>transaction boundary"]
    repo["Repository<br/>TypeORM queries ·<br/>selected raw SQL"]
    ent["Entities<br/>table mapping only"]
    port["Ports (only where needed)<br/>e.g. GeoProvider interface"]
  end
  http(["HTTP request"]) --> ctrl
  ctrl --> dto
  ctrl --> svc
  svc --> repo
  svc --> port
  repo --> ent
  repo --> pg[("MySQL")]
```

| Layer | Allowed to | Not allowed to |
|---|---|---|
| Controller | Parse and validate input (DTO), call **one** service method, map the result to a response DTO | Contain business rules, talk to repositories or the ORM |
| DTO | Declare validation (`class-validator`) and the public shape of requests/responses | Expose entity classes or internal columns (for example `password_hash`) |
| Service | Enforce domain rules (for example: no two population records for the same village, year and source), open transactions, call other modules' **exported services**, write audit entries | Import another module's repository or entity, read `process.env`, build HTTP responses |
| Repository | Encapsulate queries; raw SQL only with bound parameters | Contain business decisions |
| Entity | Map tables and relations | Be returned directly from controllers |

Suggested layout for each module:

```text
src/modules/population/
  population.module.ts          # exports only PopulationService
  population.controller.ts
  population.service.ts
  population.repository.ts      # custom repository / query methods (incl. raw SQL)
  dto/
    create-population-record.dto.ts
    population-record.response.dto.ts
  entities/
    population-record.entity.ts
  population.service.spec.ts    # unit tests (repository mocked)
test/population.e2e-spec.ts     # integration test against a real database
```

## 6. Request lifecycle

How a write request travels through the system, and where each cross-cutting concern applies.

```mermaid
sequenceDiagram
  autonumber
  actor C as Client
  participant MW as Request-id middleware<br/>+ logger
  participant G as JwtAuthGuard<br/>+ RolesGuard
  participant P as ValidationPipe
  participant Ctl as Controller
  participant S as Service
  participant R as Repository
  participant A as AuditService
  participant DB as MySQL
  participant F as Exception filter

  C->>MW: POST /api/v1/villages/12/population-records
  MW->>MW: attach X-Request-Id, start timer
  MW->>G: forward
  G->>G: verify JWT, check role (editor/contributor)
  G->>P: allowed
  P->>Ctl: validated DTO
  Ctl->>S: create(villageId, dto, user)
  S->>DB: BEGIN
  S->>R: check rules (village exists, no duplicate year/source)
  R->>DB: SELECT …
  S->>R: insert record
  R->>DB: INSERT …
  S->>A: record(user, entity, old=null, new=record)
  A->>DB: INSERT INTO audit_logs …
  S->>DB: COMMIT
  S-->>Ctl: record
  Ctl-->>C: 201 Created + response DTO
  Note over MW: log line: request id, user id, method, path, status, duration
  opt any error (validation, 401/403, rule violation, DB)
    F-->>C: consistent error body with request id
  end
```

Key rules shown here:

- **Transaction boundary = one service use case.** The data change and its audit entry are committed
  together, so a change can never be saved without its "who and when".
- **Authorization happens before validation and business logic**, so unauthenticated callers learn
  nothing about the payload rules.
- **One error format** for the whole API, produced only by the global exception filter. See [6.1 Error format](#61-error-format).
- **Every log line carries the request id**, and logs never contain passwords, tokens or full request
  bodies of auth endpoints.

### 6.1 Error format

Every error, from any layer, reaches the client in this shape (implemented by
`GlobalExceptionFilter` in `src/core/errors`):

```json
{
  "statusCode": 400,
  "error": "VALIDATION_FAILED",
  "message": "Request validation failed",
  "details": [{ "field": "year", "messages": ["year must not be greater than 2035"] }],
  "requestId": "4b1f0c2e-…",
  "timestamp": "2026-10-16T10:00:00.000Z",
  "path": "/api/v1/villages/12/population-records"
}
```

- `error` is a stable machine-readable code; `message` is for humans and may change. `details` only
  appears for field-level problems. `requestId` equals the `X-Request-Id` response header.
- Services never build HTTP errors. They throw the domain errors from `src/common`:

| Throw | Status | Default `error` | Typical use |
|---|---|---|---|
| `ValidationFailedError(details)` | 400 | `VALIDATION_FAILED` | Thrown automatically by the global `ValidationPipe`; also for checks a DTO cannot express |
| `NotFoundError('Village', id)` | 404 | `NOT_FOUND` | Missing resource |
| `ConflictError(message, code?)` | 409 | `CONFLICT` | Duplicates, concurrent edits |
| `BusinessRuleError(message, code?)` | 422 | `BUSINESS_RULE_VIOLATION` | Domain rules, e.g. `POPULATION_DUPLICATE_YEAR` |

- Known MySQL errors are translated without leaking SQL: duplicate key → 409 `DUPLICATE_RESOURCE`,
  missing foreign key → 422 `INVALID_REFERENCE`, row still referenced → 409 `RESOURCE_IN_USE`.
- Anything else becomes 500 `INTERNAL_ERROR` with a generic message; the real cause and stack trace
  are only logged, under the same request id.

### 6.2 Using `core` and `common` in a feature module

```ts
// List endpoint: query DTO extends the shared pagination parameters
export class ListVillagesQueryDto extends PaginationQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() governorateId?: number;
}

// Service: whitelist sort fields, page with skip/take, return the shared envelope
const order = parseSort(query.sort, ['name', 'updatedAt'] as const, [{ field: 'name', direction: 'ASC' }]);
const [rows, total] = await repo.findAndCount({ ...toSkipTake(query), order: /* map order */ });
return toPaginated(rows.map(toResponse), total, query);

// Configuration: inject AppConfigService, never read process.env
constructor(private readonly config: AppConfigService) {}

// Logging: Nest's Logger goes through AppLogger (request id added, secrets masked)
private readonly logger = new Logger(VillagesService.name);
this.logger.log({ msg: 'Village created', villageId });
```

Environment variables are validated at startup (`src/core/config/env.validation.ts`); the app refuses
to start with a list of every missing or invalid variable. `NODE_ENV` selects defaults: `development`
→ debug, readable logs; `test` → warnings only; `production` → info, JSON logs.

## 7. External integration

The geo provider is the only place where the system depends on something it does not control, so it
is the one place where we use an explicit **port and adapter** (hexagonal style). Feature modules use
`GeoService`, which depends on the interface; only the adapter knows the provider's URL, format and
limits. Provider and settings: [ADR-0007](../adr/0007-external-geo-provider-port-adapter.md).

```mermaid
flowchart LR
  callers["GeoController (/api/v1/geo)<br/>geography (elevation suggestions)"] --> svc["GeoService<br/>cache (TTL + LRU, shared requests) ·<br/>circuit breaker · one 503 error"]
  svc --> port{{"GeoProvider (port)<br/>searchPlaces(query) · elevations(points)"}}
  port -. implemented by .-> adapter["OpenMeteoGeoProvider (adapter)<br/>HTTP client: timeout per attempt ·<br/>retry 429/5xx with back-off ·<br/>maps answers to our types"]
  adapter --> ext["Open-Meteo<br/>geocoding (GeoNames) ·<br/>elevation (Copernicus DEM)"]
  svc <--> cache[("in-memory cache")]
  port -. test double .-> fake["fake provider / local stub server<br/>(unit and e2e tests)"]
```

- **Timeouts** on every call (`GEO_TIMEOUT_MS`, default 3 s). Any provider problem becomes one error,
  `503 GEO_PROVIDER_UNAVAILABLE`; the rest of the API keeps working, and the API never returns a 500
  because a third party failed.
- **Retries** only for transient errors (timeout, network error, 429, 5xx), with exponential back-off
  and jitter, or the provider's `Retry-After`. We do not retry on other 4xx.
- **Circuit breaker:** after repeated failures the provider is skipped for a while and callers get the
  503 at once, instead of every request waiting for timeouts and retries.
- **Caching** of successful lookups, because place coordinates and elevations rarely change. Requests
  for the same key at the same moment share one call. This also keeps us within the provider's limits.
  Cached answers keep working while the provider is down.
- Swapping providers means writing one new adapter and changing one provider binding in
  `GeoProviderModule`.

## 8. Dependency rules

These rules are what keep the modular monolith from turning into a "big ball of mud". Reviewers
check them in every pull request.

1. A module talks to another module **only through what that module exports** (its service or a read
   port). Importing another module's entity, repository or internal file is not allowed.
2. **No cycles** between modules. If two modules need each other, move the shared part into a small
   read port or into `common`, or use an event.
3. `core` and `common` depend on **nothing** in the feature modules.
4. Content modules (`population`, `history-heritage`, `economy-facilities`, `geography`) depend on
   `villages`. `villages` never depends on them. Pages that combine everything are built in
   `village-profile`.
5. Every module that changes important data writes to `audit-log` **inside the same transaction**.
6. Configuration is read only through `ConfigService` (typed, validated at startup). Hard-coded URLs,
   secrets or limits are not allowed, and nothing reads `process.env` outside `core`.
7. Only `geo-provider` calls the external API.

We may later enforce rules 1–3 automatically with a dependency check in CI
(for example `dependency-cruiser`). Until then they are a review checklist item.

## 9. API conventions (summary)

The full conventions belong to `feature/api-docs`. The architecture only fixes these points:

- All endpoints live under **`/api/v1`**. A breaking change means `/api/v2`, never a silent change.
- **Resource-oriented** URIs, nested where ownership is real, for example
  `GET /api/v1/villages/{id}/population-records`.
- List endpoints accept `page`, `limit`, `sort` and resource-specific filters, and always return the
  same envelope (data plus pagination metadata).
- Errors use the single format from section 6.

## 10. Current state vs. target

| Area | State on `main` |
|---|---|
| Docker Compose (MySQL 8.4, backend, optional frontend), health endpoint, non-root image | Done |
| Entities for all tables | Done (`feature/database-schema`) — all 18 tables load on MySQL (`cultural_practices` comes from a migration). The team schema and seed data (`qaryati schema.sql`, `qaryati_seed.sql`) load when the MySQL volume is first created; TypeORM migrations (`src/core/database/migrations`) run at startup on top of it |
| Feature modules, controllers, services | Done. `src/modules/` holds `auth`, `users`, `sources-provenance`, `audit-log`, `geo-provider`, `village`, `governorate`, `geography`, `population`, `history-heritage`, `economy-facilities`, `village-profile` and `data-quality`. The entities of `village`, `village_name`, `governorate` and `village_relations` still sit in `src/villages`, `src/village-names`, `src/governorates` and `src/village-relations` |
| Config, logging, error format, validation, `/api/v1` prefix, pagination helpers | Done (`feature/core-config`) |
| Auth, users and roles, CORS, rate limiting, first migration | Done (`feature/auth`, [ADR-0005](../adr/0005-authentication-jwt-scrypt-rate-limiting.md)) |
| Sources, verification workflow, permission policy | Done (`feature/sources-provenance`, [ADR-0004](../adr/0004-permission-policy-and-verification-workflow.md)) |
| Audit log (who changed what, when), written in the same transaction | Done (`feature/audit-log`, [ADR-0006](../adr/0006-audit-log-in-the-same-transaction.md)); recorded for sources, review decisions, villages, nearby-village links, population, history-heritage and economy-facilities |
| External geo provider (Open-Meteo) with timeout, retry, circuit breaker and cache | Done (`feature/external-api`, [ADR-0007](../adr/0007-external-geo-provider-port-adapter.md)); `geography` uses `GeoService` for elevation suggestions |
| Village list with search, filter, sort, pagination; details; names with create, edit, delete and one preferred name per village (unique index); create, edit, delete with a publishing minimum | Done (`feature/villages`, `feature/villages-write`; FULLTEXT search: [ADR-0011](../adr/0011-performance-search-and-village-profile.md)) |
| Geography: coordinates, elevation, land area, nearby villages with distances | Done (`feature/geography`) |
| Population, history and heritage, economy and facilities | Done (`feature/population` [ADR-0009](../adr/0009-population-records.md), `feature/history-heritage` [ADR-0010](../adr/0010-history-heritage-events-and-landmarks.md), `feature/economy-facilities`) |
| Conflicting and incomplete data | Done ([ADR-0008](../adr/0008-conflicting-and-incomplete-data.md)): conflicts flagged in population, events and nearby-village distances, publishing minimum, `missing` in the village profile, `/data-quality` reports. Open: public village reads still include drafts (decision 6) |
| Whole village page in one request, cached | Done (`village-profile`, [ADR-0011](../adr/0011-performance-search-and-village-profile.md)) |
| Unit tests, HTTP (e2e) tests with in-memory repositories | Done (`feature/tests`) |
| k6 load tests, before/after measurements | Done ([performance report](../performance/README.md)) |
| API documentation: one Markdown page per area, OpenAPI file, published on API-Dog | Done (`docs/api`, [API-Dog](https://lah8yvw18u.apidog.io)) |
| Cultural characteristics of villages (crafts, food, customs …) with a `CHECK` on the category | Done (`history-heritage`, migration `CreateCulturalPractices`) |
| Integration tests: the whole app on a real MySQL with the schema, seed and migrations | Done (`test/integration`, `docker-compose.test.yml`) |
| Frontend connected to the API (public site and team dashboard) | Done ([frontend/README.md](../../frontend/README.md)) |
| Seed data: 14 real villages, every record citing its source | Done (`qaryati_seed.sql`) |

**Database:** MySQL 8.4 ([ADR-0003](../adr/0003-mysql-with-typeorm-and-migrations.md)). Docker Compose,
`src/app.module.ts` and the entities all target it.

### Moving from the current folders to modules

The current one-folder-per-table structure maps onto the target modules like this (entities move into
`entities/` inside their module):

| Current folder(s) under `src/` | Target module |
|---|---|
| `villages`, `village-names`, `governorates` | `villages` |
| `village-relations` | `geography` |
| `population-records` | `population` (moved) |
| `historical-events`, `landmarks` | `history-heritage` (moved) |
| `agricultural-products`, `village-agricultural-products`, `economic-activities`, `facilities` | `economy-facilities` (moved) |
| `sources`, `verification` | `sources-provenance` (moved; the old paths re-export the entities until nothing imports them) |
| `audit-logs` | `audit-log` (moved; the old path re-exports the entity) |
| `users`, `roles`, `user-roles` | `users` (moved; used by `auth`) |
| `health` | `core` |

Each owner moves their folders when they start their branch. That way the move happens once, in the
same pull request that adds the module, instead of in one large refactor that conflicts with
everyone.

## 11. Related decisions

| ADR | Decision |
|---|---|
| [0001](../adr/0001-backend-stack-nestjs-typescript.md) | Backend stack: NestJS with TypeScript on Node.js |
| [0002](../adr/0002-modular-monolith-with-layered-feature-modules.md) | Architecture style: modular monolith with layered feature modules |
| [0003](../adr/0003-mysql-with-typeorm-and-migrations.md) | MySQL with TypeORM, a base schema script plus migrations, raw SQL for selected queries |
| [0004](../adr/0004-permission-policy-and-verification-workflow.md) | Permission policy (who may create, update, verify, delete each kind of data) and verification workflow |
| [0005](../adr/0005-authentication-jwt-scrypt-rate-limiting.md) | Authentication: JWT access tokens, scrypt password hashing, rate limiting, CORS |
| [0006](../adr/0006-audit-log-in-the-same-transaction.md) | Audit log: written in the same transaction, changed fields only, secrets redacted, read-only API |
| [0007](../adr/0007-external-geo-provider-port-adapter.md) | External geo provider: Open-Meteo behind a port, with timeout, retry, circuit breaker and cache |
| [0008](../adr/0008-conflicting-and-incomplete-data.md) | Conflicting and incomplete data: keep every value with its source, flag disagreements, never invent missing values |
| [0009](../adr/0009-population-records.md) | Population records: validation and consistency rules for population figures |
| [0010](../adr/0010-history-heritage-events-and-landmarks.md) | History and heritage: dated timeline with undated events last, conflicting dates flagged, one landmark record per place |
| [0011](../adr/0011-performance-search-and-village-profile.md) | Performance: single-query FULLTEXT search with `COUNT(*) OVER ()`, and a 30 s cached village profile endpoint |
