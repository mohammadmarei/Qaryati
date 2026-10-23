# Sources, verification and permissions API

Base URL: `/api/v1`. Errors use the single error format (architecture document, section 6.1).
Who may call each endpoint comes from the permission policy
([ADR-0004](../adr/0004-permission-policy-and-verification-workflow.md)).

**Authentication:** write endpoints need a signed-in user, sent as `Authorization: Bearer <token>`
(the token comes from `POST /auth/login`). Without one the API returns `401 UNAUTHORIZED`. If the
user's role does not allow the action, it returns `403 FORBIDDEN`.

**History:** every create, update and delete of a source, and every review decision, is written to the
audit log in the same transaction ([Audit log API](audit-log.md)). The history of source 12 is
`GET /audit-logs?entityType=source&entityId=12` (reviewer or admin).

## Endpoints

| Method | Path | Who | Success |
|---|---|---|---|
| GET | `/permissions` | anyone | 200 |
| GET | `/sources` | anyone | 200 (paginated) |
| GET | `/sources/{id}` | anyone | 200 |
| GET | `/sources/{id}/usage` | anyone | 200 |
| POST | `/sources` | contributor, editor, admin | 201 |
| PATCH | `/sources/{id}` | editor, admin | 200 |
| DELETE | `/sources/{id}` | admin | 204 |
| GET | `/verifications` | any signed-in role | 200 (paginated) |
| GET | `/verifications/{id}` | any signed-in role | 200 |
| PATCH | `/verifications/{id}` | reviewer, admin | 200 |

---

## Permissions

### `GET /permissions`
Returns the policy so clients can hide actions a role cannot perform.

```json
{
  "roles": ["admin", "editor", "reviewer", "contributor"],
  "actions": ["create", "update", "delete", "verify", "read"],
  "resources": ["village", "village-name", "…", "source", "verification", "user", "audit-log", "geo"],
  "matrix": {
    "source": {
      "create": ["contributor", "editor", "admin"],
      "update": ["editor", "admin"],
      "delete": ["admin"],
      "verify": ["reviewer", "admin"]
    }
  }
}
```

---

## Sources

### Source object

```json
{
  "id": 3,
  "title": "Village Statistics, 1945",
  "type": "census",
  "author": null,
  "organization": "Government of Palestine, Department of Statistics",
  "url": null,
  "reference": "Jerusalem, 1945",
  "publicationDate": "1945-01-01",
  "accessedAt": null,
  "notes": { "ar": "مرجع أساسي للأراضي", "en": null },
  "createdAt": "2026-10-17T11:31:23.000Z",
  "verification": { "status": "pending", "verifiedAt": null }
}
```

`type` is one of: `book`, `article`, `archive`, `census`, `website`, `oral-history`, `map`.

### `GET /sources`

| Query | Description |
|---|---|
| `q` | Search in title, author, organization and reference (2–100 characters) |
| `type` | Filter by type |
| `page`, `limit` | Pagination (defaults 1 and 20, `limit` ≤ 100) |
| `sort` | `title`, `publicationDate`, `createdAt`; prefix `-` for descending, comma-separated. Default `title` |

Response: `{ "data": [Source…], "meta": { "page", "limit", "totalItems", "totalPages" } }`

### `GET /sources/{id}`
Returns a source. `404 NOT_FOUND` if it does not exist.

### `GET /sources/{id}/usage`
How many records cite the source, per kind of data.

```json
{
  "sourceId": 1,
  "total": 2,
  "usedBy": {
    "village-name": 0, "village-relation": 0, "population-record": 2, "historical-event": 0,
    "landmark": 0, "agricultural-product": 0, "economic-activity": 0, "facility": 0
  }
}
```

### `POST /sources`

| Field | Rules |
|---|---|
| `title` | required, 3–500 characters |
| `type` | required, one of the types above |
| `author` / `organization` | at least one of them is required; each up to 255 characters |
| `url` | optional, full `http(s)://` URL |
| `reference` | optional, up to 2000 characters (publisher, archive, volume, page) |
| `publicationDate` | optional, `YYYY-MM-DD` |
| `accessedAt` | optional, ISO 8601 date-time (when an online source was consulted) |
| `notesAr`, `notesEn` | optional, up to 2000 characters |

The new source starts with `verification.status = "pending"`.

```json
{ "title": "Census of Palestine 1931", "type": "census", "author": "E. Mills", "publicationDate": "1932-01-01" }
```

### `PATCH /sources/{id}`
Send only the fields that change. `null` clears an optional field. **A verified source goes back to
`pending`** after any change.

### `DELETE /sources/{id}`
`204` with no body. Refused while records still cite the source.

### Source errors

| Status | `error` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Invalid field, unknown field, or neither author nor organization (`details` lists the fields) |
| 404 | `NOT_FOUND` | Unknown id |
| 409 | `SOURCE_DUPLICATE` | Same title, publication date and author/organization already exist |
| 409 | `SOURCE_IN_USE` | Delete while still cited; `details` lists counts per kind of data |

---

## Verifications (review queue)

### Verification object

```json
{
  "id": 3,
  "entityType": "source",
  "entityId": 3,
  "status": "verified",
  "notes": "Checked against the archive copy",
  "verifiedBy": 3,
  "verifiedAt": "2026-10-17T11:31:57.000Z"
}
```

`status`: `pending` → `verified` or `rejected`. Records enter the queue automatically when they are
created or changed.

### `GET /verifications`

| Query | Description |
|---|---|
| `status` | `pending`, `verified` or `rejected` |
| `entityType` | Kind of data, e.g. `source`, `population-record` |
| `entityId` | Id of the record |
| `page`, `limit`, `sort` | Pagination; `sort` by `id` or `verifiedAt` (default `-id`) |

### `GET /verifications/{id}`
Returns one verification record.

### `PATCH /verifications/{id}` — decide

```json
{ "status": "rejected", "notes": "The page number does not match the archive copy" }
```

| Field | Rules |
|---|---|
| `status` | `verified` or `rejected` |
| `notes` | required when rejecting; optional when verifying |

### Verification errors

| Status | `error` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Bad status, or a rejection without `notes` |
| 403 | `FORBIDDEN` | The role cannot verify this kind of data |
| 404 | `NOT_FOUND` | Unknown id |
| 422 | `VERIFICATION_NOT_PENDING` | The record was already verified or rejected |
