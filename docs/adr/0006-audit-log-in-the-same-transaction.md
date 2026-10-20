# 0006. Audit log written in the same transaction, changed fields only, read-only API

## Context

The brief asks that important changes keep a history: who changed what, when, and the old and new
value. The team schema already has the table for it:

```sql
audit_logs (id, users_id → users ON DELETE SET NULL, entity_type, entity_id,
            action, old_value JSON, new_value JSON, created_at)
```

What the history must guarantee:

- **No change without its entry.** If a source is saved, the log must say who saved it, even if the
  server crashes a moment later. An entry for a change that was rolled back must not exist either.
- **Readable history of one record.** A reviewer opening a source should see its creation, every
  edit, every review decision and its deletion, in order.
- **No secrets in the log.** The log is read by more people than the users table (reviewers), so
  password hashes and tokens must never be copied into it.
- **The log is not edited.** A history that can be changed through the API is not evidence.

The architecture already fixed two points: every module writes to `audit-log` inside its own
transaction (dependency rule 5), and `sources-provenance` depends on `audit-log`
(architecture document, section 4).

## Options considered

How entries are written:

1. **Service call inside the caller's transaction:** `AuditLogService.record(change, manager)`.
2. **TypeORM entity subscribers** (`afterInsert`, `afterUpdate`, `afterRemove`) that write an entry
   for every entity automatically.
3. **MySQL triggers** on each table.
4. **Events after commit** (publish "source updated", a listener writes the entry).

What is stored for an update:

1. **Only the fields that changed**, before and after.
2. The whole record before and after.

## Decision

- **Writing:** modules call `AuditLogService.record({ entityType, entityId, action, before, after },
  manager)` with the **EntityManager of the transaction that makes the change**. The data change, the
  verification reset and the audit entry are committed or rolled back together.
- **Who:** the user is taken from the request context, which the auth guard fills for every signed-in
  request. A caller can pass `userId` explicitly (the verification decision does), and changes made
  outside a request (for example at startup) are stored with `users_id = NULL`.
- **Actions:** `create`, `update`, `delete`, `verify`, `reject`.
  - `create` stores the whole new record as `new_value`; `delete` stores the last version as
    `old_value`, so a deleted record can still be read.
  - `update` stores **only the fields that changed**, before and after. An update that changed
    nothing writes **no entry**.
  - `verify` / `reject` are written on the **record that was reviewed** (for example
    `entity_type = 'source'`), not on the verification row, with the status and notes before and
    after. So the history of one record also shows its review decisions.
- **What is stored:** the record's own columns as JSON. Loaded relations are dropped, dates become
  ISO strings, and any field whose name contains `password`, `secret` or `token` is stored as
  `[REDACTED]`. The log still shows *that* such a field changed, never its value.
- **Names:** `entity_type` uses the resource names of the permission policy (`source`,
  `population-record`, …), the same names as `verification.entity_type`.
- **Reading:** `GET /api/v1/audit-logs` (filters: `entityType`, `entityId`, `userId`, `action`,
  `from`, `to`; newest first; paginated) and `GET /api/v1/audit-logs/{id}`.
  Permission policy: resource `audit-log`, `read` for **reviewer and admin**.
- **Append-only:** there is no endpoint, service method or repository method that updates or deletes
  an entry.
- **Module boundaries:** `audit-log` owns the `AuditLog` entity (moved from `src/audit-logs`, which now
  re-exports it). It does not map a relation to the `User` entity; the foreign key stays in the
  database. Its controller uses the permission layer from `sources-provenance/permissions`, which
  depends only on `core` and `common`. Because `sources-provenance` depends on `audit-log`, the
  audit module imports that layer directly and not the main `sources-provenance` index, so no module
  cycle appears.

## Rationale

Why a service call in the transaction:

- It is the only option that gives the "no change without its entry, no entry without its change"
  guarantee in a simple way: both writes use the same connection and the same `COMMIT`. We tested it
  on MySQL: when the audit insert fails, the source insert or update is rolled back too.
- It records **who** made the change. Triggers (option 3) run inside MySQL and do not know the
  signed-in user, unless every query first sets a session variable. They are also hidden from the code
  review and need extra database privileges to create.
- Entity subscribers (option 2) fire for every save, including internal ones (for example the
  verification reset), and do not see changes made with raw SQL or `QueryBuilder.update()`. They
  would also give `audit-log` knowledge of every other module's entities. The explicit call keeps each
  module in charge of what is important enough to audit, and keeps the dependency direction of the
  architecture.
- Events after commit (option 4) can lose the entry if the process stops between the commit and the
  listener, which breaks the main guarantee.

Why only the changed fields:

- The history answers "what changed" directly: `reference: null → "p. 23"`. With full records, the
  reader (or the frontend) would have to compare two large objects.
- It keeps the table small: an edit of one field does not copy every text column of the record.
- The seed data in `qaryati_seed.sql` already uses this shape (`{"record_status": "draft"}` →
  `{"record_status": "published"}`), so seeded and new entries read the same way.
- Create and delete still store the whole record, so the full state at any point can be rebuilt from
  the create entry and the following updates.

Why reviewers may read it: a reviewer decides whether data is correct, so they need to see what
changed since the last decision and who changed it. Editors and contributors do not need other
people's history, and admins see everything.

## Consequences

- **Positive:** every change to a source and every review decision has a who, when, what entry,
  committed atomically with the change. A deleted source can still be read from its last entry.
  Secrets never reach the log. Other modules get one call to add to their transactions.
- **Negative / trade-offs:**
  - Each module must remember to call `record(...)`. A forgotten call is not detected automatically;
    it is a review checklist item (dependency rule 5) and each module's tests should check it.
  - Changes made directly in the database (seed scripts, manual SQL) are not logged.
  - The `entity_type` filter is checked only for format (lowercase resource name), not against a fixed
    list, so new modules can log their own types without changing this module.
  - Sorting the whole table by `created_at` has no index yet. Filtering by record uses the existing
    `idx_audit_entity` index. A `created_at` index is a candidate for the performance work.
  - Append-only is enforced by the application, not by the database: a database user with `UPDATE`
    rights can still change rows.
- **Follow-up:**
  - **Content modules** (villages, population, history-heritage, economy-facilities): call
    `AuditLogService.record(...)` in their create, update and delete transactions, with the same
    resource names as the permission policy.
  - **Users module:** record role changes and enabling or disabling accounts (`entity_type = 'user'`).
  - **Database:** optionally revoke `UPDATE` and `DELETE` on `audit_logs` from the application user,
    and add an index on `created_at` if the performance tests show the need.
