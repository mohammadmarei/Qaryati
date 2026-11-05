# 0008. Conflicting and incomplete data: keep every value with its source, flag disagreements, never invent missing values

## Context

The brief asks for a strategy for **conflicting or incomplete data**. Village data comes from many
references (censuses, books, archives, oral history, maps) written at different times, so both
situations are normal, not exceptions:

- **Conflicting:** two sources give different values for the same fact. The 1931 census and a later
  book may give different populations for the same village and year; two maps may give different
  distances between the same two villages; two books may date the same event differently.
- **Incomplete:** a fact is not documented at all. A depopulated village may have no known elevation,
  no facilities, or population figures only for some years.

What we already have to build on:

- every content record can cite a source (`source_id`, [ADR-0004](0004-permission-policy-and-verification-workflow.md));
- every record has a review status (`pending`, `verified`, `rejected`) and goes back to `pending` when it
  changes;
- every change is in the audit log with the old and new value
  ([ADR-0006](0006-audit-log-in-the-same-transaction.md));
- the population module (`feature/population`) already keeps conflicting figures side by side and marks
  them `conflicting: true`.

This ADR sets the rules for **all** kinds of data, so every module handles both situations the same way.

## Options considered

For conflicts:

1. **Last write wins** — the newest value replaces the old one.
2. **One value per fact enforced by the database** (for example, a unique index on village + year).
3. **Keep every value with its source, flag the disagreement, let a reviewer decide which one to trust.**

For missing data:

1. Store a default (`0`, empty string) so every field has a value.
2. **Store `NULL` and show it as "not documented".**
3. Fill missing values automatically from the external geo provider.

## Decision

### Conflicting data

1. **Never overwrite or drop a value that has a different source.** Disagreement between references is
   information. For facts stored as rows, both rows are kept, each with its own source.
2. **Each kind of data defines what "the same fact" is** (its conflict key), and the API marks every
   record in a group with different values as `conflicting: true`:

| Data | Same fact = | Conflict when |
|---|---|---|
| Population (`population_records`) | village + year + kind of figure | different `population` values (already implemented by `feature/population`) |
| Distance (`village_relations`) | the same pair of villages, in either direction | `distance_km` differs by more than 10 % |
| Events (`historical_events`) | village + same title | different `event_date` |
| Names (`village_name`) | — | not a conflict: a village may have many names; only one may be preferred |

   Figures of different kinds (census vs. estimate) never conflict with each other.
3. **Single-valued facts** (columns on the `village` row: coordinates, elevation, land area) cannot hold
   two values. A new value replaces the old one, but the change is never silent: the old value stays in
   the audit log, and the record goes back to `pending` so a reviewer checks it.
4. **Plausibility checks flag, they do not block.** Values that are allowed but suspicious are marked for
   review instead of being rejected:
   - coordinates outside historic Palestine;
   - an elevation that differs from the external provider's by more than 100 m
     ([ADR-0007](0007-external-geo-provider-port-adapter.md));
   - a `distance_km` that differs from the straight-line distance between the two villages'
     coordinates by more than 50 %, or is shorter than it;
   - a population that changes by more than ten times between two consecutive figures of the same kind.

   Hard errors stay hard (validation `400`): negative numbers, impossible years, invalid coordinates.
5. **Reviewers resolve conflicts with the existing workflow:** verify the value they trust and reject
   the other with a reason (a rejection needs notes). Nothing is deleted, so the decision can be revisited
   and the audit log shows who decided what.
6. **What the public sees:**
   - verified and pending values are shown with their status and source; rejected values are kept but
     not shown on public pages;
   - when a page needs **one** number (for example, a population chart), it picks: verified before pending,
     then the more authoritative kind of figure (census, then official registry, then estimate), then the
     newer source; and it says that other values exist (`conflicting: true`).

### Incomplete data

7. **Missing means `NULL`, never a made-up value.** `0` is a real value (a depopulated village has a
   population of 0) and must not be used for "unknown". The API returns `null`, and the frontend shows
   "not documented" (it already shows "—").
8. **Numbers need a source.** A figure without a reference is not accepted (population already enforces
   this). Descriptive text may be saved without a source, but stays `pending` until a reviewer accepts it.
9. **A village is published only with a minimum:** current name, governorate and coordinates. Everything
   else may be missing. Publishing (`record_status = published`) without the minimum is refused with
   `422` and the list of missing fields.
10. **Completeness is visible.** The village profile returns the list of missing fields (for example
    `missing: ["elevation", "landArea", "population"]`), and editors can list villages with a given field
    missing, so gaps can be filled on purpose.
11. **External data only with confirmation.** The geo provider may **suggest** coordinates and elevation,
    but nothing is written automatically. An editor confirms the value and saves it through the normal
    API, citing the provider as the source, so it goes through review and the audit log like any other
    value.

## Rationale

- **Last write wins** hides history: the second source silently erases the first, and nobody can tell
  that they disagreed. That is exactly the loss of provenance the project is meant to prevent.
- **A unique index on the fact** forces one source to win at insert time, before anybody has compared
  the sources. It turns a normal situation into an error for the person entering data.
- **Keeping both values and flagging** costs a little more storage and a grouping query, but keeps every
  source, makes disagreements visible to reviewers and users, and leaves the decision to a person who can
  judge the sources.
- **Flagging instead of blocking** suspicious values matters for historical data: real values can look
  odd (a village that was emptied in one year), so a hard rule would reject true data.
- **`NULL` instead of defaults** keeps "unknown" and "zero" apart. Statistics then skip unknown values
  instead of counting them as zero.
- **No automatic filling** from the external provider: its data is good but not authoritative for
  historical villages (GeoNames may place a depopulated village approximately). A confirmed value with
  the provider as its source keeps the provenance honest.

## Consequences

- **Positive:** no source is lost; disagreements are visible; reviewers have one workflow for every kind
  of data; gaps in the data can be listed and filled; statistics are not distorted by invented values.
- **Negative / trade-offs:**
  - Clients that want one number must apply the selection rule (decision 6), or use the endpoint that
    already does.
  - Conflict detection needs a grouping query per kind of data. It uses the existing indexes on
    `village_id`; it is a candidate for the performance work if it becomes slow.
  - The thresholds (10 %, 50 %, 100 m, ten times) are judgement calls, kept as constants in each module so
    they can be tuned.
- **Status and follow-up:**

| Part | Owner | Status |
|---|---|---|
| Sources, review workflow, audit log (decisions 1, 3, 5, 8) | `feature/sources-provenance`, `feature/audit-log` | Done |
| External suggestions with confirmation (decision 11) | `feature/external-api` | Done (suggestion endpoints); the village form uses them |
| Population conflicts and source required (decisions 2, 8) | `feature/population` | Done ([ADR-0009](0009-population-records.md)); population changes are written to the audit log |
| Event date conflicts (decision 2) | `feature/history-heritage` | Done ([ADR-0010](0010-history-heritage-events-and-landmarks.md)) |
| Completeness list in the village profile (decision 10) | `feature/villages` | Done (`missing` in `GET /villages/{id}/profile`) |
| Reviewer and editor reports across all villages: conflicts, plausibility checks (decision 4), missing data (decision 10) | `feature/sources-provenance` (`data-quality` module) | Done (see below) |
| Distance conflicts and checks on new relations; elevation compared with the geo provider (decisions 2, 4) | `feature/geography` | Done (see [geography API](../api/geography.md)): links are flagged `conflicting` and `warnings`, a distance needs a source, and `geography/suggestions` compares the elevation with the provider. The reports check the same rules across all villages |
| Publishing minimum (decision 9) | `feature/villages` | Done (`POST/PATCH/DELETE /villages`, see [villages API](../api/villages.md)) |
| Public view rules (decision 6) | `feature/villages` | Open: village reads still return drafts |

## Implementation: data-quality reports

The `data-quality` module (`backend/src/modules/data-quality`, API: [docs/api/data-quality.md](../api/data-quality.md))
gives the people who curate the data one place to find what needs attention, across all villages:

| Endpoint | For | What it lists |
|---|---|---|
| `GET /data-quality/conflicts` | reviewers | Facts with more than one value (population per year and kind, event date per title, distance per pair of villages), each value with its source, review status and **its latest audit-log entry: who entered or last changed it, and when** |
| `GET /data-quality/issues` | reviewers, editors | Plausibility checks: coordinates outside historic Palestine, population jumps over ten times, distances shorter than the straight line or more than 1.5 times longer, a village listed as near itself |
| `GET /data-quality/incomplete` | editors | Villages with undocumented fields (same names as the profile's `missing`) |
| `GET /data-quality/summary` | all three | Counts of the above |

How it fits the decisions:

- **Read-only.** A reviewer resolves a conflict with the existing workflow: verify the trusted value and
  reject the others with a reason (`PATCH /verifications/{id}`). A conflict is **open** while more than
  one value is not rejected; once resolved it leaves the default list (`status=all` still shows it).
  Every step is in the audit log: who entered each value, and who decided.
- **Linked to the audit log.** Each value shows its latest audit entry, so the reviewer sees who
  entered a disputed figure without opening another page. For this, population changes are now written
  to the audit log in the same transaction, like the other content modules.
- **One query per report**, in raw SQL with bound parameters, because the per-village services of the
  content modules cannot answer "every conflict in the database" without loading every record.
  Conflict queries first group the content table alone and only then join the review status for the few
  facts found. Page and total come from one query (`COUNT(*) OVER ()`).
- **Measured** on the large synthetic seed (20,008 villages, 160,026 population figures, 60,017 events):
  conflicts about 0.2 s, issues about 1.2 s (the population-jump window over every figure), incomplete
  villages about 15 ms, any report for one village under 10 ms. The summary runs every report, so it is
  cached for one minute.
- **Seed data:** `qaryati_seed.sql` gives every seeded record a review entry (`pending`), so seeded
  values can be verified or rejected through the API like any other. Records inserted by hand in SQL
  without a review entry show `verification: null` and cannot be decided until they are queued.
