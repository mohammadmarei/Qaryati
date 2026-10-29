# Data-quality API

Base URL: `/api/v1`. Errors use the single error format (architecture document, section 6.1).
Rules and thresholds: [ADR-0008](../adr/0008-conflicting-and-incomplete-data.md).

Read-only reports across all villages for the people who curate the data. Nothing here changes data:
a reviewer resolves a conflict with `PATCH /verifications/{id}` (verify the trusted value, reject the
others with a reason), and an editor fills a gap through the owning module's API.

**Authentication:** a signed-in **editor, reviewer or admin** (permission policy resource `data-quality`).
Without a user: `401`; contributors: `403`.

## Endpoints

| Method | Path | Success |
|---|---|---|
| GET | `/data-quality/summary` | 200 |
| GET | `/data-quality/conflicts` | 200 (paginated) |
| GET | `/data-quality/issues` | 200 (paginated) |
| GET | `/data-quality/incomplete` | 200 (paginated) |

All lists accept `page` and `limit` (default 1 and 20, `limit` at most 100) and return the shared
pagination envelope.

---

## `GET /data-quality/summary`

Counts for a dashboard. Cached for one minute.

```json
{
  "villages": { "total": 8, "complete": 7 },
  "openConflicts": { "population-record": 1, "historical-event": 1, "village-relation": 3 },
  "issues": {
    "coordinates-outside-region": 1,
    "population-jump": 1,
    "distance-shorter-than-straight-line": 2,
    "distance-too-long": 1,
    "self-relation": 1
  },
  "missing": { "coordinates": 0, "governorate": 0, "elevation": 1, "landArea": 1, "population": 0, "history": 0 }
}
```

## `GET /data-quality/conflicts`

The same fact with different values in different records.

| Parameter | Meaning |
|---|---|
| `type` | `population-record`, `historical-event` or `village-relation` (default: all) |
| `status` | `open` (default): more than one value is not rejected yet. `all`: also resolved conflicts |
| `villageId` | Only this village |

| Type | Same fact = | Disagreeing field |
|---|---|---|
| `population-record` | village + year + kind of figure | `population` |
| `historical-event` | village + Arabic title | `eventDate` |
| `village-relation` | the same two villages, in either direction | `distanceKm` (differs by more than 10 %) |

```json
{
  "data": [
    {
      "type": "population-record",
      "village": { "id": 3, "name": "بتير" },
      "key": { "referenceYear": 2007, "typeOfFigure": "census" },
      "field": "population",
      "open": true,
      "values": [
        {
          "recordId": 8,
          "value": 4390,
          "source": { "id": 1, "title": "Palestinian Population, Housing and Establishments Census 2017" },
          "verification": null,
          "lastChange": null
        },
        {
          "recordId": 27,
          "value": 4600,
          "source": { "id": 2, "title": "Palestine: Land of Olives and Vines - Cultural Landscape of Southern Jerusalem, Battir" },
          "verification": { "id": 13, "status": "pending" },
          "lastChange": { "action": "create", "userId": 4, "userName": "Yousef Amer", "at": "2026-10-29T20:55:50.000Z" }
        }
      ]
    }
  ],
  "meta": { "page": 1, "limit": 20, "totalItems": 1, "totalPages": 1 }
}
```

| Field | Meaning |
|---|---|
| `open` | `true` while more than one value is not rejected |
| `verification` | The value's review entry; use its `id` with `PATCH /verifications/{id}`. `null` for records loaded from the seed scripts, which have no review entry |
| `lastChange` | The value's latest audit-log entry (who entered or last changed it, and when); full history: `GET /audit-logs?entityType=…&entityId=…` |

**Resolving:** reject the values that are wrong, with a reason:

```http
PATCH /api/v1/verifications/13
{ "status": "rejected", "notes": "Not in the official 2007 census tables" }
```

The conflict then leaves the default (`open`) list; the rejected value stays stored and the decision is
in the audit log.

## `GET /data-quality/issues`

Values that are allowed but look wrong. Rejected records are not reported.

| Parameter | Meaning |
|---|---|
| `check` | One of the checks below (default: all) |
| `villageId` | Only this village |

| Check | Flags |
|---|---|
| `coordinates-outside-region` | A village whose coordinates are outside historic Palestine |
| `population-jump` | A figure more than 10 times larger or smaller than the previous figure of the same kind |
| `distance-shorter-than-straight-line` | A recorded distance shorter than the straight line between the two villages (0.5 km tolerance) |
| `distance-too-long` | A recorded distance more than 1.5 times the straight line (plus 0.5 km) |
| `self-relation` | A village listed as near itself |

```json
{
  "data": [
    {
      "check": "population-jump",
      "village": { "id": 7, "name": "جفنا" },
      "recordType": "population-record",
      "recordId": 28,
      "message": "Population changes from 1800 (2017) to 25000 (2022): more than 10 times",
      "details": { "typeOfFigure": "census", "previousYear": 2017, "previousPopulation": 1800, "previousRecordId": 21, "year": 2022, "population": 25000 }
    }
  ],
  "meta": { "page": 1, "limit": 20, "totalItems": 1, "totalPages": 1 }
}
```

## `GET /data-quality/incomplete`

Villages with undocumented fields. `0` is a value; only "not recorded" counts as missing.

| Parameter | Meaning |
|---|---|
| `missing` | Comma-separated: `coordinates`, `governorate`, `elevation`, `landArea`, `population`, `history`. Villages missing **all** of them. Without it: villages missing at least one |
| `governorateId` | Only this governorate |

```json
{
  "data": [
    { "village": { "id": 2, "name": "دير استيا", "governorateId": 6 }, "missing": ["elevation", "landArea"] }
  ],
  "meta": { "page": 1, "limit": 20, "totalItems": 1, "totalPages": 1 }
}
```

The field names are the same as `missing` in `GET /villages/{id}/profile`.

## Errors

| Status | `error` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Unknown `type`, `status`, `check` or `missing` value, or an invalid id (`details` lists the fields) |
| 401 | `UNAUTHORIZED` | No signed-in user |
| 403 | `FORBIDDEN` | Contributors |

## Performance

Measured on the large synthetic seed (20,008 villages, 160,026 population figures): conflicts about
0.2 s, issues about 1.2 s, incomplete about 15 ms; filtered to one village, every report answers in under
10 ms.
