# 0007. External geo provider: Open-Meteo behind a port, with timeout, retry, circuit breaker and cache

## Context

The brief asks the backend to integrate one external API for maps or coordinates, and to handle its
failures with a timeout, retries and a cache. The architecture already decided *where* this lives: a
`geo-provider` module with a port (interface) and one adapter, and only that module calls the outside
service (architecture document, sections 4 and 7; dependency rule 7).

What Qaryati needs from such a service:

- **Place search:** an editor types a village name (Arabic or English) and gets candidate places with
  coordinates, to fill `village.latitude` / `longitude`.
- **Elevation:** for given coordinates, the height in metres, to fill `village.elevation_meters`.

The database already has these columns (`latitude`, `longitude` as `DECIMAL(9,6)`,
`elevation_meters`), and the frontend already shows them (village page: coordinates, elevation, map).
**No schema change is needed.**

Constraints:

- Free for a university project, without a credit card or a key that must be shared in the repository.
- Arabic names should work.
- The service may be slow or down. Village pages and editing must keep working when it is.

## Options considered

Provider:

1. **Open-Meteo** — geocoding (based on GeoNames) and elevation (Copernicus DEM, 90 m) in one service,
   no key for non-commercial use, Arabic names via `language=ar`.
2. **OpenStreetMap Nominatim** — very good place search, but strict usage policy (at most 1 request per
   second, a custom User-Agent required, bulk use not allowed) and no elevation.
3. **Google Maps / Mapbox** — excellent data, but need an API key and billing account.

Where resilience lives:

1. In the HTTP client of the adapter (timeout, retry) and in the service in front of the port (cache,
   circuit breaker).
2. A ready-made library (for example `opossum` for the circuit breaker, `cache-manager` for caching).

## Decision

- **Provider: Open-Meteo**, through one adapter, `OpenMeteoGeoProvider`. Endpoints and an optional key
  (`GEO_GEOCODING_URL`, `GEO_ELEVATION_URL`, `GEO_API_KEY`) come from configuration.
- **Port:** `GeoProvider` with `searchPlaces(search)` and `elevations(points)`, in our own types
  (`GeoPlace`, `GeoPoint`). Other modules use `GeoService`, never the adapter.
- **Resilience:**

| Mechanism | Where | Setting (default) |
|---|---|---|
| Timeout per attempt (`AbortController`) | adapter HTTP client | `GEO_TIMEOUT_MS` (3000) |
| Retries for timeout, network error, 429 and 5xx only; exponential back-off with jitter, or `Retry-After` (at most 5 s) | adapter HTTP client | `GEO_RETRIES` (2), `GEO_RETRY_DELAY_MS` (200) |
| Circuit breaker: after N consecutive failures, skip the provider for a cooldown, then let one trial call through | `GeoService` | `GEO_CIRCUIT_THRESHOLD` (5), `GEO_CIRCUIT_COOLDOWN` (30 s) |
| Cache of successful answers: time limit, maximum size (least recently used dropped), concurrent requests for the same key share one call, failures are not cached | `GeoService` | `GEO_CACHE_TTL` (1 day), `GEO_CACHE_MAX_ENTRIES` (1000) |

- **One error for callers:** any provider problem becomes `503 GEO_PROVIDER_UNAVAILABLE` in the single
  error format. Provider details are only logged.
- **Region filter:** place search keeps only results inside historic Palestine (a bounding box), so a
  name that also exists elsewhere does not suggest the wrong place. It can be turned off per request.
- **API:** `GET /api/v1/geo/places`, `GET /api/v1/geo/elevation`, `GET /api/v1/geo/status`, for any
  signed-in role (permission policy resource `geo`), so anonymous traffic cannot use up the provider.
- **Suggestions only:** the geo endpoints never write to the database. An editor confirms a suggestion
  and saves it through the village API, which records the source, verification and audit as usual
  ([ADR-0008](0008-conflicting-and-incomplete-data.md)).
- **Own code instead of libraries** for the circuit breaker and cache: together they are about 100 lines,
  fully covered by tests, and easy to explain in the report.

## Rationale

Why Open-Meteo:

- It covers **both** needs (place search and elevation) with one provider, one adapter and one set of
  failure rules.
- No key and no billing account for non-commercial use, so every team member and the Docker setup work
  out of the box. A key can still be configured later for commercial use.
- Its geocoding is based on GeoNames, which includes many Palestinian villages, also depopulated ones,
  and returns Arabic names when they exist.
- Nominatim's policy (1 request per second, no bulk use) fits badly with seeding or checking many
  villages. Google and Mapbox need keys and billing.

Why these resilience mechanisms:

- **Timeout:** without it, a hanging provider holds a request (and a server connection) for as long as
  the operating system allows. 3 s is long enough for a normal answer and short enough for a form.
- **Retry only transient errors:** a timeout, network error, 429 or 5xx may pass; a 400 will not, so
  retrying it only adds load. Back-off with jitter spreads retries out, so many clients do not retry at
  the same moment.
- **Circuit breaker:** retries alone make an outage worse: every request waits for all attempts. After
  repeated failures we stop calling for a short time and answer 503 at once. A 4xx does not count as a
  failure, because it says nothing about the provider's health.
- **Cache:** coordinates and elevation of a place do not change, so a day is safe. It cuts latency and
  calls to the provider, and cached answers keep working while the provider is down. Coordinates are
  rounded to 5 decimals (about 1 m) for the cache key.
- **In-memory** cache is enough for one backend instance. If the backend is scaled to several
  instances, each has its own cache; a shared cache (for example Redis) would then be the next step.

## Consequences

- **Positive:** editors can find coordinates and elevation without leaving the dashboard. A slow or
  broken provider affects only the geo endpoints, never village pages. The provider can be replaced by
  writing one adapter.
- **Negative / trade-offs:**
  - The backend needs outbound internet access to Open-Meteo (the Docker setup has it by default).
  - GeoNames may not know every small or depopulated village, or may give a slightly different
    position; that is why results are suggestions that an editor confirms.
  - Open-Meteo asks for attribution (GeoNames, Copernicus DEM, Open-Meteo); the frontend should show it
    where these values are used.
  - The cache is lost on restart and is not shared between instances.
- **Follow-up:**
  - **`feature/geography`:** use `GeoService.elevations(...)` to suggest missing elevations for
    villages that have coordinates, and to check a village's coordinates against the region.
  - **Frontend:** in the village form, a "find coordinates" button calling `GET /geo/places`, and
    filling the elevation from `GET /geo/elevation`.
  - **Docker:** pass `GEO_*` variables to the backend service only when the defaults need to change.
