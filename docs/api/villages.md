# Villages API (list, search, details)

Base URL: `/api/v1`. Errors use the single error format (architecture document, section 6.1).
Reading is public. Writing needs a signed-in role ([ADR-0004](../adr/0004-permission-policy-and-verification-workflow.md)).

## Endpoints

| Method | Path | Success |
|---|---|---|
| GET | `/villages` | 200 |
| GET | `/villages/:id` | 200 |
| GET | `/villages/:id/names` | 200 |
| GET | `/villages/:id/profile` | 200 |
| GET | `/governorates` | 200 |
| POST | `/villages` | 201 |
| PATCH | `/villages/:id` | 200 |
| DELETE | `/villages/:id` | 204 |
| POST | `/villages/:id/names` | 201 |
| GET | `/village-names/:id` | 200 |
| PATCH | `/village-names/:id` | 200 |
| DELETE | `/village-names/:id` | 204 |

## `GET /villages`

| Parameter | Meaning |
|---|---|
| `search` | Name search, Arabic or English (see below) |
| `governorateId` | Positive integer |
| `administrativeArea` | Part of the administrative area name |
| `sortBy` | `id`, `current_name`, `english_name`, `administrative_area`, `created_at` |
| `order` | `ASC` (default) or `DESC` |
| `page`, `limit` | Pagination, `limit` 1–100, default 10 |

```json
{
  "data": [ { "id": 3, "current_name": "بتير", "english_name": "Battir", "...": "..." } ],
  "pagination": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 }
}
```

### Search

`search` looks in the current name, the English name and every alternative name of the village
(`village_name`), through a FULLTEXT `ngram` index (ADR-0003):

- **Partial words match:** `بتي` finds بتير, `sinj` finds Sinjil.
- **Diacritics and tatweel are ignored:** `بِتّير` finds بتير.
- **Alef forms are the same letter:** `ارطاس` finds أرطاس.
- **Case does not matter** in English.
- **Every word must match**, in any order: `istiya deir` finds Deir Istiya.
- **Alternative names count:** `Gophna` finds Jifna.
- Words of one letter are ignored. A search with no word of 2 letters or more is a `400`.
- Without `sortBy`, the best matches come first; with `sortBy`, the given order applies.

Behind the index is a normalised `village.search_text` column. It is filled when the app starts for
every village that has none yet (for example villages added by the seed script). Code that changes a
village's names must call `VillageSearchIndex.refresh(villageId)` after the change is saved.

## `GET /villages/:id/profile`

The whole village page in one response: use it instead of one request per section
([ADR-0011](../adr/0011-performance-search-and-village-profile.md)).

```json
{
  "village": { "id": 3, "current_name": "بتير", "governorate": { "...": "..." }, "names": [ "..." ] },
  "verification": { "status": "verified", "verifiedAt": "2026-09-28T07:20:00.000Z" },
  "population": { "data": [ "..." ], "meta": { "page": 1, "limit": 100, "totalItems": 3, "totalPages": 1 } },
  "historicalEvents": { "data": [ "..." ], "meta": { "...": "..." } },
  "landmarks": { "data": [ "..." ], "meta": { "...": "..." } },
  "culturalPractices": { "data": [ "..." ], "meta": { "...": "..." } },
  "relations": { "data": [ "..." ], "meta": { "...": "..." } },
  "facilities": { "data": [ "..." ], "meta": { "...": "..." } },
  "economicActivities": { "data": [ "..." ], "meta": { "...": "..." } },
  "agriculturalProducts": { "data": [ "..." ], "meta": { "...": "..." } },
  "missing": ["elevation", "landArea"],
  "generatedAt": "2026-10-29T18:20:00.000Z"
}
```

- Each section has the same items and order as its own endpoint (for example
  `GET /villages/:id/historical-events`), up to 100 items; `meta.totalItems` says whether there are more.
- `missing` lists what is not documented yet: `coordinates`, `governorate`, `elevation`, `landArea`,
  `population`, `history` (ADR-0008, decision 10).
- `verification` is the review state of the village record itself (`null` when it has none).
- The profile is cached for **30 seconds**: a change shows on it after at most 30 s (the section
  endpoints show it at once). Headers: `Cache-Control: public, max-age=30`, `X-Cache: HIT` or `MISS`.
- A request with `Cache-Control: no-cache` skips the cached copy and stores the fresh one. The dashboard
  sends it right after an edit, so editors see their change at once.

## Writing villages

| Endpoint | Who | Notes |
|---|---|---|
| `POST /villages` | contributor, editor, admin | Only `currentName` is required. The village is always created as `draft` |
| `PATCH /villages/:id` | editor, admin | Send only what changes; `null` clears an optional field. `recordStatus` can be `draft` or `published` |
| `DELETE /villages/:id` | admin | Refused while the village has content |

Body fields (camelCase): `currentName`, `englishName`, `nameOriginAr`, `nameOriginEng`, `arabicDescription`,
`engDescription`, `historicalOverviewAr`, `historicalOverviewEng`, `latitude`, `longitude`, `governorateId`,
`administrativeArea`, `elevationMeters`, `landAreaDunums`, `image`, `altImage`. Both calls return the same
object as `GET /villages/:id`.

Rules (ADR-0008):

- **Publishing minimum:** `recordStatus: "published"` needs a name, a governorate and coordinates. Otherwise `422`
  `VILLAGE_INCOMPLETE` with the missing fields in `details`. A published village cannot lose them either.
- **Coordinates come together:** `latitude` and `longitude` are both set or both cleared (`400`).
  Ranges: latitude -90 to 90, longitude -180 to 180, elevation -500 to 9000 m (negative values are real near the Dead Sea), area 0 or more.
- **Missing is `null`**, never `0` or an empty string.
- **Duplicates:** same name in the same governorate is `409` `VILLAGE_DUPLICATE`.
- **Unknown `governorateId`** is `400` on that field.
- **Review and audit:** a new or changed village goes to the review queue (`pending`) and the change is written to the audit log with the old and new value, in the same transaction.
- **Search:** changing `currentName` or `englishName` refreshes the village's search text.
- **Delete:** `409` `VILLAGE_HAS_CONTENT` while population, events, landmarks, facilities, activities, crops or relations exist; remove those first. Alternative names go with the village.

## Names of a village

A village has a structured list of names (course spec, section 1). `GET /villages/:id/names` lists them, the
preferred one first.

| `nameType` | Meaning |
|---|---|
| `current` | The name in use today. The **preferred** name, shown as the village name, is a current one |
| `alternative` | Another spelling of the current name (Battir / Bittir) |
| `transliteration` | The name in another script, e.g. Latin letters |
| `former` | A name used before the current one |
| `historical` | A name found in historical sources (registers, travellers, old maps) |

Body (`POST /villages/:id/names`): `arName` (required), `engName`, `nameType` (required), `isPreferred`,
`meaning` (documented meaning or origin), `sourceId`. `PATCH /village-names/:id` takes the same fields;
send only what changes, `null` clears `engName`, `meaning` or `sourceId`.

| Who | Contributors, editors and admins add; editors and admins edit; admins delete |
|---|---|

Rules:

- **One preferred name per village**, and it is a `current` one. Making a name preferred takes the flag from
  the previous one in the same transaction; the database enforces it as well (functional unique index
  `uq_vn_one_preferred`, migration `OnePreferredNamePerVillage`).
- **The preferred name cannot be deleted or un-preferred** (`409 NAME_IS_PREFERRED`): make another name
  preferred first.
- **Former and historical names cite a source** (`400` on `sourceId` otherwise), as ADR-0008 asks of claims
  about the past.
- **Duplicates:** the same Arabic name of the same type for the village is `409 VILLAGE_NAME_DUPLICATE`.
- **Review, audit, search:** a new or changed name enters the review queue and the audit log in the same
  transaction, and the village search text is rebuilt, so search finds the new name at once.

## Errors

| Status | `error` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` / `BAD_REQUEST` | Invalid query, unknown `sortBy`, search without a 2-letter word, non-numeric id |
| 404 | `NOT_FOUND` | Unknown village |
| 409 | `VILLAGE_DUPLICATE` / `VILLAGE_HAS_CONTENT` | Same name in the governorate; delete with content left |
| 409 | `VILLAGE_NAME_DUPLICATE` / `NAME_IS_PREFERRED` | Same name and type twice; deleting or un-preferring the preferred name |
| 422 | `VILLAGE_INCOMPLETE` | Publishing without name, governorate or coordinates |
