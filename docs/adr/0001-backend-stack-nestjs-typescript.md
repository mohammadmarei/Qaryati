# 0001. Backend stack: NestJS with TypeScript on Node.js

## Context

The project allows one backend technology from: Spring Boot (Java), Node.js with Express.js or NestJS,
or Django REST Framework / FastAPI (Python). The choice must be justified on **maintainability,
security, testability, scalability and development efficiency**.

Facts that shape the choice:

- Four developers work in parallel on separate feature branches. Clear module boundaries and a familiar language reduce merge conflicts and onboarding
  time.
- The workload is a **read-heavy, I/O-bound JSON API** over a relational database: search, village
  details and history lookups, plus authenticated edits. There is no heavy computation.
- The existing front end is written in **TypeScript** (with React), and the team works in that language
  every day.
- Mandatory concerns: versioned REST API, JWT-style authentication and roles, request validation, one
  error format, ORM plus raw SQL, Docker, API documentation, k6 load testing.

## Options considered

1. **NestJS (TypeScript, Node.js)** — opinionated framework with modules, dependency injection,
   guards, pipes, interceptors and exception filters on top of Express.
2. **Express.js (Node.js)** — minimal HTTP framework; structure, DI and validation are left to us.
3. **Spring Boot (Java)** — mature, very complete enterprise framework.
4. **Django REST Framework / FastAPI (Python)** — productive, with a strong ORM (Django) or fast,
   typed endpoints (FastAPI).

## Decision

We build the backend with **NestJS on Node.js using TypeScript**, versions pinned in
`backend/package.json` (NestJS 12, TypeScript 6, Node 24 image in the Dockerfile).

## Rationale

| Criterion | Why NestJS fits |
|---|---|
| **Maintainability** | Modules give every business capability a clear boundary and a public API (`exports`), which supports our modular monolith ([ADR-0002](0002-modular-monolith-with-layered-feature-modules.md)). TypeScript types catch mistakes across module boundaries at compile time, and the front end and back end share one language and can share type definitions. |
| **Security** | Built-in places for every cross-cutting check: **guards** for JWT authentication and role checks, a global **ValidationPipe** that can reject unknown fields (`whitelist`, `forbidNonWhitelisted`), **exception filters** so stack traces never leak, and well-maintained modules for rate limiting (`@nestjs/throttler`), CORS and secure headers. |
| **Testability** | Dependency injection lets us replace any provider with a fake. `Test.createTestingModule()` builds a module with mocked repositories or a fake geo provider, so business rules can be unit-tested without HTTP or a database. Jest and Supertest are already set up for e2e tests. |
| **Scalability** | The app is stateless (JWT, no server session), so it scales horizontally behind a load balancer. Node's non-blocking I/O suits our database-bound, read-heavy load. We will verify this with k6 rather than assume it. |
| **Development efficiency** | One language for the whole team. The Nest CLI generates modules, controllers and services in a consistent shape. First-class integrations exist for TypeORM, config, Swagger/OpenAPI (exportable to API-Dog) and caching. The project skeleton, health endpoint and Docker setup already exist on `main`. |

Why not the others:

- **Express.js:** we would have to build ourselves what NestJS already provides (DI, module boundaries,
  guards, validation, error filters), and four people would likely build it four different ways. In a
  project where architecture and modularity matter most, that inconsistency is a real risk.
- **Spring Boot:** technically excellent and equally structured. But the team's daily language is
  TypeScript, the JVM toolchain adds setup and build time, and the front end could not share types.
  The extra power (for example, a complex transaction manager or batch jobs) is not needed at our
  scale.
- **Django REST / FastAPI:** strong options, but they mean a second language next to the TypeScript
  front end. Django's conventions do not map as naturally onto our module/branch split. FastAPI
  leaves structure (DI scopes, module boundaries) largely to us, much like Express.

## Consequences

- **Positive:** a consistent structure across all feature branches, cross-cutting concerns (auth,
  validation, errors, logging) applied in one place, and easy mocking for unit tests.
- **Negative / trade-offs:**
  - NestJS relies on decorators and DI "magic". New contributors must learn modules and providers, and
    circular imports between modules show up as runtime errors. We mitigate this with the dependency
    rules in [ADR-0002](0002-modular-monolith-with-layered-feature-modules.md).
  - The Node.js event loop handles CPU-heavy work badly. We accept this because the workload is
    I/O-bound; anything heavy (for example, large exports) would need a worker.
  - We use recent major versions (NestJS 12, TypeScript 6), so some community examples will be
    written for older APIs. We keep versions pinned through `package-lock.json`, and upgrade only in
    dedicated pull requests.
- **Follow-up:**
  - `feature/core-config`: global `ValidationPipe`, exception filter, typed `ConfigService` validated
    at startup.
  - `feature/auth`: JWT strategy, `RolesGuard`, password hashing, throttling, CORS.
  - `feature/api-docs`: generate the OpenAPI document from Nest decorators and import it into API-Dog.
