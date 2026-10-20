# Audit log API

Base URL: `/api/v1`. Errors use the single error format (architecture document, section 6.1).
Design and rules: [ADR-0006](../adr/0006-audit-log-in-the-same-transaction.md).

The audit log is **read-only**. Entries are written automatically by the modules that make the
changes, in the same transaction as the change. There is no endpoint to create, edit or delete them.

**Authentication:** both endpoints need a signed-in user (`Authorization: Bearer <token>`) with the
role **reviewer** or **admin**. Without a user the API returns `401 UNAUTHORIZED`; with another role,
`403 FORBIDDEN`.

## Endpoints

| Method | Path | Who | Success |
|---|---|---|---|
| GET | `/audit-logs` | reviewer, admin | 200 (paginated) |
| GET | `/audit-logs/{id}` | reviewer, admin | 200 |

## What is recorded

| Action | When | `oldValue` | `newValue` |
|---|---|---|---|
| `create` | a record is created | `null` | the whole new record |
| `update` | a record is changed | only the changed fields, before | only the changed fields, after |
| `delete` | a record is deleted | the whole last version | `null` |
| `verify` | a reviewer verifies a record | `{ status, notes }` before | `{ status: "verified", notes }` |
| `reject` | a reviewer rejects a record | `{ status, notes }` before | `{ status: "rejected", notes }` |

- `entityType` / `entityId` name the record the change is about, with the resource names of the
  permission policy (`source`, `population-record`, …). Review decisions are logged on the reviewed
  record, so `?entityType=source&entityId=12` returns the full history of source 12.
- An update that changes nothing writes no entry. A request that fails (validation, conflict, error)
  writes no entry.
- Field names inside `oldValue` / `newValue` are the database column names (`notes_ar`,
  `publication_date`, …). Dates are ISO 8601 strings in UTC.
- Fields whose name contains `password`, `secret` or `token` are stored as `"[REDACTED]"`.

Currently recorded: sources (create, update, delete) and review decisions on any record. Other modules
add their entries as they are built.

---

## `GET /audit-logs`

Query parameters (all optional):

| Parameter | Meaning |
|---|---|
| `entityType` | Resource name, e.g. `source` (lowercase letters and `-`) |
| `entityId` | Record id (integer ≥ 1); use with `entityType` |
| `userId` | Changes made by this user |
| `action` | `create`, `update`, `delete`, `verify` or `reject` |
| `from`, `to` | ISO 8601 date-times, inclusive; `from` must not be after `to` |
| `page`, `limit` | Pagination (default 1 and 20, `limit` at most 100) |
| `sort` | `createdAt` or `id`, `-` for descending; default `-createdAt` (newest first) |

Example: the history of one source.

```http
GET /api/v1/audit-logs?entityType=source&entityId=10
Authorization: Bearer <reviewer token>
```

```json
{
  "data": [
    {
      "id": 15,
      "entityType": "source",
      "entityId": 10,
      "action": "reject",
      "userId": 3,
      "changedFields": ["notes", "status"],
      "oldValue": { "notes": null, "status": "pending" },
      "newValue": { "notes": "التاريخ غير مؤكد", "status": "rejected" },
      "createdAt": "2026-10-20T22:14:18.000Z"
    },
    {
      "id": 14,
      "entityType": "source",
      "entityId": 10,
      "action": "update",
      "userId": 2,
      "changedFields": ["notes_ar", "reference"],
      "oldValue": { "notes_ar": null, "reference": null },
      "newValue": { "notes_ar": "نسخة مصورة", "reference": "ملف 12، ص 4" },
      "createdAt": "2026-10-20T22:14:17.000Z"
    },
    {
      "id": 13,
      "entityType": "source",
      "entityId": 10,
      "action": "create",
      "userId": 4,
      "changedFields": ["id", "title", "author", "organization", "source_type", "publication_date", "…"],
      "oldValue": null,
      "newValue": { "id": 10, "title": "سجل قرية لفتا", "organization": "أرشيف بلدية القدس", "…": "…" },
      "createdAt": "2026-10-20T22:14:17.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 20, "totalItems": 3, "totalPages": 1 }
}
```

| Field | Meaning |
|---|---|
| `userId` | Who made the change; `null` for changes outside a signed-in request or a deleted user |
| `changedFields` | Field names that appear in `oldValue` or `newValue` |

Errors:

| Status | `error` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Invalid filter or sort, or `from` after `to` (`details` lists the fields) |
| 401 | `UNAUTHORIZED` | No signed-in user |
| 403 | `FORBIDDEN` | The role cannot read the audit log |

## `GET /audit-logs/{id}`

Returns one entry in the same shape. `404 NOT_FOUND` if it does not exist, `400` if the id is not a
number.
