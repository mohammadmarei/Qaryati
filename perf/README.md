# Load tests (k6)

Results and analysis: [`docs/performance/README.md`](../docs/performance/README.md). Raw k6 summaries and
`EXPLAIN ANALYZE` output: [`results/`](results).

| Script | What it measures |
|---|---|
| [`k6/search.js`](k6/search.js) | `GET /villages?search=` with a mix of 20 Arabic and English terms |
| [`k6/village-page.js`](k6/village-page.js) | A whole village page: 8 section requests, or `PROFILE=1` for `GET /villages/:id/profile` |
| [`k6/write.js`](k6/write.js) | `POST /villages/:id/population-records` as a contributor |

Default load: 20 virtual users for 30 s (10 for writes). Change it with `-e VUS=50 -e DURATION=1m`.

## Run

From the repository root, with Docker running. k6 runs in a container on the Compose network, so nothing
needs installing. On Git Bash for Windows, prefix `docker run` with `MSYS_NO_PATHCONV=1`.

```bash
# 1. Database and API, with the rate limit off (otherwise k6 is throttled at 300 requests a minute)
RATE_LIMIT_ENABLED=false docker compose up -d --build db backend

# 2. Large synthetic dataset: 20,000 villages and about 320,000 related rows (dev database only)
docker compose exec -T db sh -c 'mysql --default-character-set=utf8mb4 -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' < perf/seed/seed-large.sql

# 3. Restart the API once, so it fills the search text of the new villages
RATE_LIMIT_ENABLED=false docker compose restart backend

# 4. Tests
docker run --rm -i --network qaryati_default -e BASE_URL=http://backend:3000/api/v1 \
  -v "$PWD/perf:/perf" grafana/k6:0.54.0 run --summary-export /perf/results/search.json /perf/k6/search.js
docker run --rm -i --network qaryati_default -e BASE_URL=http://backend:3000/api/v1 -e PROFILE=1 \
  -v "$PWD/perf:/perf" grafana/k6:0.54.0 run /perf/k6/village-page.js
docker run --rm -i --network qaryati_default -e BASE_URL=http://backend:3000/api/v1 \
  -v "$PWD/perf:/perf" grafana/k6:0.54.0 run /perf/k6/write.js

# 5. Remove the synthetic data (and the records the write test added), then turn the rate limit back on
docker compose exec -T db sh -c 'mysql --default-character-set=utf8mb4 -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' < perf/seed/cleanup-large.sql
docker compose up -d backend
```

## SQL analysis

Run `EXPLAIN ANALYZE` on the query you change, before and after, and keep the output in `results/`:

```bash
docker compose exec -T db sh -c 'mysql --default-character-set=utf8mb4 -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -t' < my-explain.sql
```
