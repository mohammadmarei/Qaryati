# Geography API

Nearby villages with distances, and the geographic facts of a village (coordinates, elevation, land area).
Rules: [ADR-0008](../adr/0008-conflicting-and-incomplete-data.md). Reading is public; writing needs a signed-in
role ([ADR-0004](../adr/0004-permission-policy-and-verification-workflow.md)).

## Endpoints

| Method | Path | Who | Success |
|---|---|---|---|
| GET | `/villages/:villageId/relations` | public | 200 (paginated) |
| POST | `/villages/:villageId/relations` | contributor, editor, admin | 201 |
| GET | `/village-relations/:id` | public | 200 |
| PATCH | `/village-relations/:id` | editor, admin | 200 |
| DELETE | `/village-relations/:id` | admin | 204 |
| GET | `/villages/:villageId/geography` | public | 200 |
| PATCH | `/villages/:villageId/geography` | editor, admin | 200 |
| GET | `/villages/:villageId/geography/suggestions` | any signed-in role | 200 |

## Nearby villages

`POST` body: `relatedVillageId` (required), `distanceKm`, `description`, `sourceId`.
`PATCH` body: `distanceKm`, `description`, `sourceId` (send only what changes; `null` clears). The two villages of a
link cannot change: delete it and create a new one. `GET` lists accept `page`, `limit` and `sort`
(`distanceKm`, `id`; a leading `-` is descending).

A link is **one fact in either direction**: "A is near B" shows in the list of A and in the list of B.
`nearbyVillage` is the village at the other end, seen from the village in the URL.

```json
{
  "id": 7, "villageId": 1, "relatedVillageId": 2,
  "nearbyVillage": { "id": 2, "currentName": "جفنا", "englishName": null },
  "distanceKm": 12, "description": null, "sourceId": 5,
  "conflicting": false,
  "warnings": [],
  "verification": { "status": "pending", "verifiedAt": null }
}
```

Rules:

- **Not near itself:** `relatedVillageId` equal to the village is `400`. The other village must exist (`400` on the field).
- **A distance needs a source** (decision 8): `distanceKm` without `sourceId` is `400`. A link with only a description may have no source.
  A link that keeps a distance cannot lose its source.
- **Conflicts are kept, not overwritten** (decisions 1, 2): links for the same pair with different distances all stay.
  When they differ by more than 10 %, each one is `conflicting: true`. A reviewer resolves it by rejecting the value
  they do not trust; a rejected link no longer counts, so the flag goes away.
- **Duplicates:** the same pair (either direction), the same distance and the same source is `409` `RELATION_DUPLICATE`.
- **Warnings flag, they never block** (decision 4): `distance-shorter-than-straight-line`, `distance-too-long`
  (more than 50 % above the straight line, with 0.5 km tolerance) and `self-relation` (only old data can have it).
  The record is saved and returned with the warning so a reviewer looks at it.
- **Review and audit:** a new or changed link goes to the review queue (`pending`) and the change is written to the audit log
  with the old and new value, in the same transaction.

## Geography of a village

`GET /villages/:id/geography`:

```json
{
  "villageId": 3, "currentName": "بتير",
  "latitude": 31.724, "longitude": 35.126, "elevationMeters": 700, "landAreaDunums": null,
  "governorateId": 2, "administrativeArea": null, "recordStatus": "published",
  "missing": ["landArea"],
  "warnings": [],
  "verification": { "status": "pending", "verifiedAt": null }
}
```

- Missing values are `null` ("not documented"), never `0`. `missing` lists the gaps (`coordinates`, `elevation`, `landArea`),
  with the same names as `missing` in the village profile.
- `warnings: ["coordinates-outside-region"]` when the point is outside historic Palestine. It is allowed and flagged.

`PATCH /villages/:id/geography` body: `latitude`, `longitude`, `elevationMeters`, `landAreaDunums`. Send at least one;
`null` clears a value. It uses the same rules as `PATCH /villages/:id` (this endpoint calls it): latitude and longitude come
together, a published village keeps its coordinates, a new value replaces the old one, the old value stays in the audit
log and the village goes back to review (decision 3).

`GET /villages/:id/geography/suggestions` asks the external provider ([ADR-0007](../adr/0007-external-geo-provider-port-adapter.md))
for the elevation at the village's coordinates and shows it next to the stored value:

```json
{
  "villageId": 3, "provider": "open-meteo", "cached": false,
  "elevation": { "currentMeters": 700, "suggestedMeters": 690, "differenceMeters": 10, "differsFromProvider": false }
}
```

**Nothing is saved** (decision 11). An editor confirms the value with `PATCH /villages/:id/geography`.
`differsFromProvider` is true when the stored elevation is more than 100 m away from the provider's.

## Errors

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Bad field, a village near itself, missing village or source in the body, distance without a source, latitude without longitude, empty geography body |
| 401 / 403 | | No token / role not allowed |
| 404 | `NOT_FOUND` | Unknown village or link |
| 409 | `RELATION_DUPLICATE` | Same pair, distance and source already saved |
| 422 | `VILLAGE_NO_COORDINATES` | Suggestions asked for a village without coordinates |
| 422 | `VILLAGE_INCOMPLETE` | A change would leave a published village without its coordinates |
| 503 | `GEO_PROVIDER_UNAVAILABLE` | The external provider is down (suggestions only) |
