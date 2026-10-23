# 0004. Permission policy and verification workflow

## Context

The brief requires the team to define *who is allowed to create, edit, verify, or remove different
types of village information*, and to treat sources and data quality as part of the domain: important
historical and population information must reference its source, and conflicting or incomplete data
must not silently overwrite what exists.

The team agreed on four roles: `admin`, `editor`, `reviewer`, `contributor`. Authentication (login,
JWT, assigning roles to users) belongs to `feature/auth`. This decision covers what each role is
*allowed to do* once the caller is known, and how records move through review.

## Options considered

Where authorization rules live:

1. **Role lists on each endpoint** — `@Roles('editor', 'admin')` written in every controller.
2. **One permission policy** — a single matrix of *resource × action → roles*, with endpoints
   declaring the permission they need: `@RequirePermission('source', 'update')`.
3. **Ownership-based rules** (for example, "contributors may edit their own records") or a library
   such as CASL.

How review works:

1. A `verified` flag on every table.
2. **One `verification` record per data record** (`entity_type`, `entity_id`, `status`), managed by
   one service.

## Decision

**A single permission policy** in the `sources-provenance` module
(`permissions/permission-policy.ts`), enforced by `PermissionsGuard` through
`@RequirePermission(resource, action)`:

| Kind of data | create | update | verify | delete |
|---|---|---|---|---|
| Village content (village, names, relations, population, events, landmarks, products, activities, facilities) | contributor, editor, admin | editor, admin | reviewer, admin | admin |
| Sources | contributor, editor, admin | editor, admin | reviewer, admin | admin |
| Verification queue | — (records enter automatically) | — | reviewer, admin (decide) | — |
| Users and roles | admin | admin | — | admin |
| Audit log ([ADR-0006](0006-audit-log-in-the-same-transaction.md)) | — (written automatically) | — | — | — (read: reviewer, admin) |
| Geo lookups ([ADR-0007](0007-external-geo-provider-port-adapter.md)) | — | — | — | — (read: any signed-in role) |

- **Reading published data needs no permission.** The verification queue is readable by every
  signed-in role.
- **No user** on a protected endpoint → `401 UNAUTHORIZED`. **Role not allowed** →
  `403 FORBIDDEN`. Both use the API's single error format.
- `GET /api/v1/permissions` publishes the matrix so clients can hide actions a role cannot perform.
  The server always checks again.

**Contract with `feature/auth`:** after verifying the token, the auth guard sets `request.user` to
`{ id: number, roles: string[] }` (`AuthenticatedUser`). The permissions guard only reads it, and
records the user id in the request context for logs.

**Verification workflow**, one `verification` row per record:

```
create / change ──▶ pending ──verify──▶ verified
                       │
                       └──reject (reason required)──▶ rejected
```

- A record enters the queue as `pending` in the **same transaction** that creates it.
- **Any change to a verified or rejected record sends it back to `pending`**, so changed data is never
  presented as verified, and nothing is overwritten without a new review.
- Only `pending` records can be decided (`422 VERIFICATION_NOT_PENDING` otherwise). The decision
  stores who decided and when. A rejection must say why.
- Content modules call `VerificationService.request / markChanged / remove` inside their own
  transactions, for records they have already checked. `sources-provenance` never looks up records
  in other modules' tables (architecture rule 1).

**Source rules:**

- A source names who produced it: an **author, an organization, or both**.
- The same work is not registered twice: same title (case-insensitive), publication date and
  author/organization → `409 SOURCE_DUPLICATE`.
- **A source that is still cited cannot be deleted** (`409 SOURCE_IN_USE`, with counts per kind of
  data). The foreign keys to `sources` are `ON DELETE SET NULL`, so deleting a cited source would
  silently erase provenance. `GET /sources/:id/usage` shows where a source is cited.

## Rationale

- **One policy instead of role lists everywhere:** the whole answer to "who may do what" fits in one
  table that the team, reviewers and the instructor can read. It is unit-tested as data (for example:
  "only admins delete", "contributors never verify"). With role lists, the same rule is copied into
  dozens of controllers and drifts apart.
- **Permissions, not roles, in controllers:** endpoints say *what* they need (`source:update`), not
  *who* may do it. Changing a rule means editing the matrix, not every controller.
- **Not ownership-based yet:** the tables have no `created_by` column, so "edit your own record" cannot
  be enforced reliably. Contributors therefore create, and editors curate. A library such as CASL would
  add a dependency for rules that a small typed matrix expresses fully.
- **A separate verification record instead of a flag per table:** one workflow, one queue and one
  service for every kind of data. Content tables stay unchanged, and the reviewer and time are kept
  with the decision.
- **Reset to `pending` on change:** this is the simplest strategy that guarantees we never show changed
  data as verified, and it makes every change visible in the review queue.
- **Usage check in SQL:** counting citations across the tables that reference `sources` is a read-only
  `UNION ALL` query with bound parameters (ADR-0003). It is the one place this module reads other
  tables, and it only reads the foreign keys that point at its own table.

## Consequences

- **Positive:** a single, testable answer to "who may do what". Data cannot appear as verified after it
  changes, and provenance cannot be lost by deleting a cited source. Other modules get
  `@RequirePermission`, `SourcesService.assertExists` and `VerificationService` ready to use.
- **Negative / trade-offs:**
  - The permissions guard depends on the auth guard running first. `feature/auth` registers its JWT
    guard globally, so this holds for every endpoint. The module's tests simulate the auth guard with
    the agreed `request.user` contract, so they do not need real tokens.
  - No "edit your own record" for contributors until the schema tracks `created_by`.
  - The citation check and the delete are not atomic with inserts happening in other modules at the
    same moment. A citation added during the delete would be set to `NULL` by the foreign key. We
    accept this for an admin-only, rare operation.
  - `verification` has no unique index on (`entity_type`, `entity_id`) in the team schema. The service
    keeps one row per record, and a unique index would enforce it in the database too.
- **Follow-up:**
  - **Migrations:** add a unique index on `verification (entity_type, entity_id)`.
  - **Content modules:** use `@RequirePermission` on write endpoints, call `SourcesService.assertExists`
    before linking a source, and call `VerificationService` in their transactions.
  - **`feature/audit-log`:** record who changed what inside the same transactions (done:
    [ADR-0006](0006-audit-log-in-the-same-transaction.md) — sources and review decisions are logged).
  - **`feature/sources-provenance` (next step):** the strategy for conflicting or incomplete data, such
    as two sources giving different population figures for the same year.
