# History and heritage API (events and landmarks)

Base URL: `/api/v1`. Errors use the single error format (architecture document, section 6.1).
Lists use the shared pagination envelope and `?page=&limit=&sort=` parameters (API conventions).
Design and rules: [ADR-0010](../adr/0010-history-heritage-events-and-landmarks.md).

**Authentication:** reading is public. Writing needs a signed-in user with the right role
(`Authorization: Bearer <token>`): contributors, editors and admins create; editors and admins update;
admins delete. Without a user: `401`; with the wrong role: `403`.

Every created or changed record goes to the review queue (`verification.status = pending`) and is
written to the audit log.

## Endpoints

| Method | Path | Success |
|---|---|---|
| GET | `/villages/:villageId/historical-events` | 200 |
| POST | `/villages/:villageId/historical-events` | 201 |
| GET | `/historical-events/:id` | 200 |
| PATCH | `/historical-events/:id` | 200 |
| DELETE | `/historical-events/:id` | 204 |
| GET | `/villages/:villageId/landmarks` | 200 |
| POST | `/villages/:villageId/landmarks` | 201 |
| GET | `/landmarks/:id` | 200 |
| PATCH | `/landmarks/:id` | 200 |
| DELETE | `/landmarks/:id` | 204 |
| GET | `/villages/:villageId/cultural-practices` | 200 |
| POST | `/villages/:villageId/cultural-practices` | 201 |
| GET | `/cultural-practices/:id` | 200 |
| PATCH | `/cultural-practices/:id` | 200 |
| DELETE | `/cultural-practices/:id` | 204 |

---

## Historical events

### `GET /villages/:villageId/historical-events`

The village timeline. Without `sort`, events are ordered oldest first and **undated events come last**.

| Parameter | Meaning |
|---|---|
| `q` | Searches the Arabic and English titles |
| `fromYear`, `toYear` | Keep only dated events in these years (1000–9999); `fromYear` must not be after `toYear` |
| `sourceId` | Only events citing this source |
| `sort` | `eventDate`, `titleAr`, `createdAt`; prefix `-` for descending. Undated events stay last |
| `page`, `limit` | Pagination, `limit` up to 100 |

```http
GET /api/v1/villages/3/historical-events?fromYear=1900
```

```json
{
  "data": [
    {
      "id": 1,
      "villageId": 3,
      "titleAr": "إدراج بتير في قائمة التراث العالمي",
      "titleEng": "Battir inscribed on the World Heritage List",
      "descriptionAr": "سُجلت بتير ضمن موقع أرض الزيتون والكروم.",
      "descriptionEng": "Battir was inscribed as part of the Land of Olives and Vines site.",
      "eventDate": "2014-06-20",
      "sourceId": 2,
      "conflicting": false,
      "createdAt": "2026-10-20T20:16:21.000Z",
      "updatedAt": "2026-10-20T20:16:21.000Z",
      "verification": null
    }
  ],
  "meta": { "page": 1, "limit": 20, "totalItems": 1, "totalPages": 1 }
}
```

- `eventDate` is `YYYY-MM-DD`, or `null` when the date is not documented.
- `conflicting: true` means another event of the same village has the same title but a different date.
  Both are kept; a reviewer decides which one to trust.

### `POST /villages/:villageId/historical-events`

```json
{
  "titleAr": "بناء محطة القطار",
  "titleEng": "Railway station built",
  "descriptionAr": "أُنشئت المحطة على الخط الحديدي القديم.",
  "eventDate": "1890-01-01",
  "sourceId": 2
}
```

| Field | Rule |
|---|---|
| `titleAr` | Required, up to 500 characters; spaces are collapsed |
| `titleEng` | Optional, up to 500 characters |
| `descriptionAr`, `descriptionEng` | Optional, up to 10,000 characters; line breaks are kept |
| `eventDate` | Optional, `YYYY-MM-DD`, a real day, year 1000 or later, not in the future |
| `sourceId` | Optional, must be an existing source |

### `PATCH /historical-events/:id`

Send only the fields that change. `null` clears any field except `titleAr`. An event cannot move to
another village. The event goes back to `pending`.

---

## Landmarks

### `GET /villages/:villageId/landmarks`

Without `sort`, landmarks are ordered by type, then Arabic name.

| Parameter | Meaning |
|---|---|
| `q` | Searches the Arabic and English names |
| `type` | e.g. `religious_site` (case does not matter) |
| `sourceId` | Only landmarks citing this source |
| `sort` | `nameAr`, `type`, `createdAt`; prefix `-` for descending |
| `page`, `limit` | Pagination, `limit` up to 100 |

```json
{
  "id": 4,
  "villageId": 4,
  "nameAr": "برك سليمان",
  "nameEng": "Solomon's Pools",
  "type": "archaeological_site",
  "descriptionAr": "ثلاث برك مائية قديمة قرب القرية.",
  "descriptionEng": "Three ancient reservoirs near the village.",
  "imageUrl": "/uploads/landmarks/solomons-pools.jpg",
  "sourceId": 8,
  "createdAt": "2026-10-20T20:16:21.000Z",
  "updatedAt": "2026-10-20T20:16:21.000Z",
  "verification": null
}
```

`imageUrl` is `null` when the landmark has no image; show a text-only card.

### `POST /villages/:villageId/landmarks`

| Field | Rule |
|---|---|
| `nameAr` | Required, up to 255 characters; spaces are collapsed |
| `nameEng` | Optional, up to 255 characters |
| `type` | Optional, lowercase words joined by underscores, e.g. `historic_building`; input is lowercased first |
| `descriptionAr`, `descriptionEng` | Optional, up to 10,000 characters |
| `imageUrl` | Optional, up to 255 characters, an `http(s)://` URL or a path starting with `/` |
| `sourceId` | Optional, must be an existing source |

### `PATCH /landmarks/:id`

Send only the fields that change. `null` clears any field except `nameAr`. The landmark goes back to
`pending`.

---

## Cultural practices

Cultural characteristics of a village (course spec, section 4): traditional crafts, foods, agricultural
practices, customs. Stored in `cultural_practices` (migration `CreateCulturalPractices`).

| `category` | Examples |
|---|---|
| `craft` | Embroidery, pottery, basket weaving |
| `food` | Musakhan, maftoul |
| `agricultural-practice` | Terrace farming, shared spring irrigation |
| `custom` | Wedding customs, the olive harvest gathering |
| `music-dance` | Dabke, traditional songs |
| `dress` | The village thobe |
| `other` | Anything else documented |

### `GET /villages/:villageId/cultural-practices`

`?category=food&q=…&sort=nameAr`. Without `sort`, by category then Arabic name. The village profile
(`GET /villages/:id/profile`) includes them as `culturalPractices`.

### `POST /villages/:villageId/cultural-practices`

| Field | Rule |
|---|---|
| `category` | Required, one of the list above; the database checks it too (`chk_cp_category`) |
| `nameAr` | Required, up to 255 characters; spaces are collapsed |
| `nameEng` | Optional, up to 255 characters |
| `descriptionAr`, `descriptionEng` | Optional, up to 10,000 characters |
| `sourceId` | Optional (descriptive text, ADR-0008 decision 8), must be an existing source |

`PATCH /cultural-practices/:id` takes the same fields; `null` clears any field except `category` and
`nameAr`. The record goes back to `pending`.

- The same village, category and Arabic name twice is `409 CULTURAL_PRACTICE_DUPLICATE`.
- A village that still has cultural practices cannot be deleted (`409 VILLAGE_HAS_CONTENT`), and a source a
  practice cites counts as used.

---

## Errors

| Status | `error` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Invalid body or query: bad date, date in the future, `fromYear` after `toYear`, bad `type` or `imageUrl`, unknown `sourceId`, unknown sort field |
| 401 | `UNAUTHORIZED` | Writing without a signed-in user |
| 403 | `FORBIDDEN` | The user's role may not do this |
| 404 | `NOT_FOUND` | Unknown village, event, landmark or cultural practice |
| 409 | `HISTORICAL_EVENT_DUPLICATE` | Same village, title, date and source already stored |
| 409 | `LANDMARK_DUPLICATE` | Same village, Arabic name and type already stored |
| 409 | `CULTURAL_PRACTICE_DUPLICATE` | Same village, category and Arabic name already stored |
