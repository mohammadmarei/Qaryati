# Qaryati
Advanced Software Project

## Documentation

- [Architecture](docs/architecture/README.md) — system context, modules and boundaries, request flow, dependency rules
- [Database design (ERD)](docs/database/README.md) — tables, relations, delete rules, known gaps
- Architecture Decision Records (ADRs)
  - [ADR-0001 — Backend stack: NestJS with TypeScript](docs/adr/0001-backend-stack-nestjs-typescript.md)
  - [ADR-0002 — Modular monolith with layered feature modules](docs/adr/0002-modular-monolith-with-layered-feature-modules.md)
  - [ADR-0003 — MySQL with TypeORM, a base schema script plus migrations, raw SQL for selected queries](docs/adr/0003-mysql-with-typeorm-and-migrations.md)
  - [ADR-0004 — Permission policy and verification workflow](docs/adr/0004-permission-policy-and-verification-workflow.md)
  - [ADR-0006 — Audit log written in the same transaction](docs/adr/0006-audit-log-in-the-same-transaction.md)
  - [ADR-0007 — External geo provider behind a port, with timeout, retry, circuit breaker and cache](docs/adr/0007-external-geo-provider-port-adapter.md)
  - [ADR-0008 — Conflicting and incomplete data](docs/adr/0008-conflicting-and-incomplete-data.md)
- API reference
  - [Sources, verification and permissions](docs/api/sources-provenance.md)
  - [Audit log](docs/api/audit-log.md)
  - [Geo (external map service)](docs/api/geo.md)
  - [Data quality: conflicts, checks, missing data](docs/api/data-quality.md)

## Running with Docker

Requirements: Docker with Compose v2 (Docker Desktop on Windows/macOS).

```bash
cp .env.example .env        # then set DB_PASSWORD
docker compose up --build -d
```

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

Configuration lives in `.env` (git-ignored). `.env.example` lists every variable; `DB_PASSWORD` has no default, so the stack will not start until it is set. The backend receives the connection as `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD` and `DB_DATABASE`.

### Troubleshooting

- **`ports are not available ... 3306`** — a MySQL server is already running on your machine (for example XAMPP). Stop it, or set `MYSQL_PORT=3307` (or any free port) in `.env`. Only the host port changes; the backend still reaches the database inside Docker on 3306.
- **Running the backend without Docker** — start only the database with `docker compose up -d db`, copy `backend/.env.example` to `backend/.env`, and set `DB_PORT` to your `MYSQL_PORT`.
- **`docker: command not found`** right after installing Docker Desktop — open a new terminal so it picks up the updated `PATH`.
