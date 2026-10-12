# Qaryati
Advanced Software Project

## Running with Docker

Requirements: Docker with Compose v2 (Docker Desktop on Windows/macOS).

```bash
cp .env.example .env        # then set POSTGRES_PASSWORD
docker compose up --build -d
```

| Service | URL | Notes |
|---|---|---|
| Backend | http://localhost:3000 | Health check: `GET /health` |
| PostgreSQL | `localhost:5432` | Bound to localhost only |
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

Configuration lives in `.env` (git-ignored). `.env.example` lists every variable; `POSTGRES_PASSWORD` has no default, so the stack will not start until it is set.

### Troubleshooting

- **`ports are not available ... 5432`** — a PostgreSQL server is already installed on your machine. Set `POSTGRES_PORT=5433` (or any free port) in `.env`. Only the host port changes; the backend still reaches the database inside Docker on 5432.
- **`docker: command not found`** right after installing Docker Desktop — open a new terminal so it picks up the updated `PATH`.
