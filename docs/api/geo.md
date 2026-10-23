# Geo API (external map service)

Base URL: `/api/v1`. Errors use the single error format (architecture document, section 6.1).
Design, provider and settings: [ADR-0007](../adr/0007-external-geo-provider-port-adapter.md).

These endpoints look things up in the external provider (Open-Meteo) to **suggest** coordinates and
elevation while editing a village. They never change data: an editor confirms a suggestion and saves it
through the village API.

**Authentication:** any signed-in role (`Authorization: Bearer <token>`). Without a user: `401`.

## Endpoints

| Method | Path | Success |
|---|---|---|
| GET | `/geo/places?q=…` | 200 |
| GET | `/geo/elevation?lat=…&lng=…` | 200 |
| GET | `/geo/status` | 200 |

Every answer says which provider answered and whether it came from the cache (`cached: true`).

---

## `GET /geo/places`

Places matching a name, with coordinates. By default only places inside historic Palestine are
returned.

| Parameter | Meaning |
|---|---|
| `q` | Place name, Arabic or English (2–100 characters), required |
| `lang` | `ar` (default) or `en`: language of the returned names |
| `limit` | 1–20, default 10 |
| `country` | Optional two-letter country code filter, e.g. `PS` |
| `withinPalestine` | `false` to search worldwide (default `true`) |

```http
GET /api/v1/geo/places?q=لفتا&limit=5
Authorization: Bearer <token>
```

```json
{
  "provider": "open-meteo",
  "cached": false,
  "places": [
    {
      "name": "لفتا",
      "latitude": 31.7955,
      "longitude": 35.196,
      "country": "Israel",
      "countryCode": "IL",
      "region": "القدس",
      "district": null,
      "elevationM": 680,
      "featureCode": "PPLQ",
      "providerId": "281124"
    }
  ]
}
```

`featureCode` is the GeoNames kind of place, e.g. `PPL` (populated place), `PPLQ` (abandoned populated
place). The values above are an example; real results depend on the provider's data.

## `GET /geo/elevation`

| Parameter | Meaning |
|---|---|
| `lat` | Latitude, −90 to 90, required |
| `lng` | Longitude, −180 to 180, required |

```json
{ "provider": "open-meteo", "cached": true, "latitude": 31.7955, "longitude": 35.196, "elevationM": 712 }
```

`elevationM` is `null` where the provider has no value. Source: Copernicus DEM, 90 m resolution.

## `GET /geo/status`

```json
{ "provider": "open-meteo", "circuit": "closed", "cacheEntries": 14 }
```

`circuit` is `closed` (normal), `open` (provider skipped after repeated failures) or `half-open` (one
trial call allowed).

## Errors

| Status | `error` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Missing or invalid parameter (`details` lists the fields); nothing is sent to the provider |
| 401 | `UNAUTHORIZED` | No signed-in user |
| 503 | `GEO_PROVIDER_UNAVAILABLE` | The provider timed out, failed after retries, or is skipped for a while after repeated failures |

A 503 affects only these endpoints; the rest of the API keeps working. Answers already in the cache are
still returned while the provider is down.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `GEO_GEOCODING_URL` | `https://geocoding-api.open-meteo.com/v1/search` | Place search endpoint |
| `GEO_ELEVATION_URL` | `https://api.open-meteo.com/v1/elevation` | Elevation endpoint |
| `GEO_API_KEY` | — | Only for the provider's commercial plan |
| `GEO_TIMEOUT_MS` | `3000` | Time limit per attempt |
| `GEO_RETRIES` | `2` | Extra attempts for transient errors |
| `GEO_RETRY_DELAY_MS` | `200` | First back-off delay (doubles each retry) |
| `GEO_CACHE_TTL` | `86400` | Cache lifetime in seconds (`0` disables the cache) |
| `GEO_CACHE_MAX_ENTRIES` | `1000` | Cache size |
| `GEO_CIRCUIT_THRESHOLD` | `5` | Consecutive failures before skipping the provider |
| `GEO_CIRCUIT_COOLDOWN` | `30` | Seconds the provider is skipped |

Data attribution: place data © GeoNames; elevation © Copernicus DEM (ESA); service by Open-Meteo.
