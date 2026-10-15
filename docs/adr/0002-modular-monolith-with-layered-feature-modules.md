# 0002. Architecture style: modular monolith with layered feature modules

## Context

The brief asks each team to *investigate architectural alternatives, choose one, and justify the
trade-offs*. It requires clear module boundaries, controlled dependency direction, business rules
that are testable without infrastructure, and an external integration that can be replaced with
limited impact. Performance is measured with load tests.

What we know about the system:

- One cohesive domain, the **village**, with many dependent parts (names, geography, population,
  history, heritage, economy, facilities) and shared cross-cutting needs (sources, verification,
  audit, authorization).
- Many operations touch more than one part *and* must be audited atomically. For example, adding a
  population record also writes an audit entry, and both must succeed or fail together.
- One relational database ([ADR-0003](0003-mysql-with-typeorm-and-migrations.md)).
- Four developers, one feature branch per capability.
- Performance is measured with k6 on read-heavy and write scenarios, and the result must be explained
  and improved.

## Options considered

1. **Layered monolith, organised by technical layer** — `controllers/`, `services/`, `repositories/`
   folders shared by the whole app.
2. **Modular monolith** — one deployable app split into **feature modules** (one per business
   capability), each layered internally (controller → service → repository), with explicit public
   APIs and dependency rules.
3. **Hexagonal / Clean Architecture everywhere** — every module has a framework-free domain core,
   ports for all I/O, and adapters for HTTP, database and external services.
4. **Microservices** — separate services (for example, villages, population, auth, audit) with their
   own databases, talking over HTTP or messages.

## Decision

We use a **modular monolith**. The NestJS app is divided into feature modules matching the business
capabilities (`villages`, `geography`, `population`, `history-heritage`, `economy-facilities`,
`sources-provenance`, `audit-log`, `auth`/`users`), plus platform modules (`core`, `common`) and a
read-side `village-profile` module.

Inside each module we use a simple **layered** structure: controller and DTOs, then service
(business rules and transaction boundary), then repository, then entities.

We apply **ports and adapters only where infrastructure really varies**: the external geo provider,
and any other third-party dependency added later. We do not apply them to every CRUD module.

The module map, layer rules and dependency rules are in the [architecture document](../architecture/README.md#4-module-view).

## Rationale

- **Against microservices:** our main write paths need *one transaction* that covers a change and its
  audit entry. Across services that becomes a distributed transaction, or eventual consistency with
  compensation logic. Microservices also add network latency to every read, which directly hurts the
  measured performance, and they multiply Docker services, configs and failure modes for a team of
  four. They solve scaling and team-autonomy problems we do not have.
- **Against a layer-first monolith:** a shared `services/` folder has no boundaries. Any service can
  call any repository, so coupling grows silently, and four people editing the same folders cause
  constant merge conflicts. Feature modules map one-to-one to our branches, so each person mostly
  works inside their own folder.
- **Against full hexagonal everywhere:** wrapping every simple CRUD module in domain objects, ports and
  mappers triples the code without improving modularity, performance or security. Testability already comes
  from Nest DI (services get mocked repositories). We keep the hexagonal idea where it pays off: the
  external API, which must be replaceable and must survive failures.
- **For the modular monolith:**
  - **Clear boundaries:** a Nest module exports only its service. Other modules cannot reach its
    repository or entities.
  - **Controlled dependency direction:** content modules depend on `villages`, never the reverse. Full
    village pages are composed in `village-profile`, so `villages` stays small and acyclic.
  - **Consistency:** a single database transaction per use case.
  - **Performance:** in-process calls, and the freedom to optimise hot reads with raw SQL and caching
    in one place (`village-profile`).
  - **Evolvability:** if one capability ever needs to scale on its own, a module with a clean public
    API is the natural seam to extract it.

## Consequences

- **Positive:** parallel work with few conflicts, cohesive modules, simple deployment (one backend
  container), atomic writes with audit, and fast in-process reads.
- **Negative / trade-offs:**
  - Boundaries are enforced by **convention and review**, not by the network. A careless import can
    still couple two modules. We mitigate this with the dependency rules in the architecture document,
    a pull-request checklist item, and optionally a `dependency-cruiser` check in CI later.
  - Everything is deployed together, so one bad module can bring the whole API down. We accept this at
    our scale, and health checks plus tests limit the risk.
  - All modules share one database. Each module owns its tables (listed in the architecture document),
    and other modules must not query them directly.
- **Follow-up:**
  - Each owner creates their module under `src/modules/<name>/` and moves the existing entity folders
    into it when starting their branch (mapping in the architecture document, section 10).
  - `feature/core-config` provides `core` and `common` (config, logging with request id, error filter,
    validation, pagination DTOs) first, because every module depends on them.
  - `feature/audit-log` exposes an `AuditService.record(...)` that runs inside the caller's
    transaction.
  - `feature/external-api` implements the `GeoProvider` port with a caching, resilient adapter.
