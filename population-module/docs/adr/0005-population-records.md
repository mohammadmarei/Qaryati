# ADR-0005: Population records — validation and consistency rules

- Status: Proposed
- Date: 2026-10-17
- Owner: Person 3 (`feature/population`)
- Note: check `docs/adr/` for the next free number and rename this file if 0005 is already taken.

## Context

The project requires population to be modeled as **historical records** (value, reference year, source),
retrievable as a history per village, and asks each team to **define its own validation and consistency rules**.
Figures come from different references (censuses, registries, estimates) and often disagree.
The data-quality requirements say the system must not silently overwrite conflicting data.

## Decision

**Shape.** A record has `population`, `referenceYear`, `sourceId`, optional `typeOfFigure` and `notes`.
Endpoints: `GET/POST /api/v1/villages/{villageId}/population-records`, `GET/PATCH/DELETE /api/v1/population-records/{id}`.

**Validation rules (request level, DTO):**
1. `population` is an integer from 0 to 1,000,000. Zero is valid: a depopulated village has a documented population of zero. The upper bound catches typos such as an extra digit.
2. `referenceYear` is an integer from 1800 (no reliable earlier figures).
3. `sourceId` is required on create and cannot be cleared on update: a figure without a reference is not accepted.
4. `typeOfFigure` is lowercase words joined by hyphens (`census`, `estimate`, `official-registry`) and is normalized (trim, lowercase) so duplicates are detected reliably.

**Consistency rules (service level, need the database or today's date):**
5. `referenceYear` must not be in the future.
6. The village must exist (404) and the source must exist (400 on the `sourceId` field, because it is a bad payload, not a missing URL).
7. The same village + year + source + kind of figure is stored once (409 `POPULATION_DUPLICATE`); the client must update the existing record.
8. A record cannot move to another village.

**Conflicting data.** Two sources may report different values for the same village, year and kind of figure.
Both are **kept**; neither overwrites the other. The API marks every record in such a group with `conflicting: true`
so consumers and reviewers can see the disagreement. Figures of different kinds (census vs. estimate) never conflict.
The flag is computed with one raw SQL query (`GROUP BY year, kind HAVING COUNT(DISTINCT population) > 1`), which also serves as the project's native-SQL example for this module.

**Review and consistency of the workflow.** Create, update and delete run in one transaction together with the
verification-queue call (`request`, `markChanged`, `remove`), so a record is never saved without its review entry.
A changed record returns to `pending`, so edited data is never shown as verified.
Permissions come from the shared policy: contributors/editors/admins create, editors/admins update, admins delete; reading is public.

## Alternatives considered

- **Unique index on (village, year)** — rejected: it forces one source to win and hides real disagreement between references.
- **Reject a record when its value differs from another source** — rejected for the same reason; disagreement is data, not an error.
- **Require population > 0** — rejected: it makes depopulated villages impossible to represent.
- **Pick a "preferred" figure per year in the API** — deferred: needs a curation workflow (editors choose), which can be added later without changing the stored data.

## Consequences

- Reviewers see every reported figure and its source; nothing is lost on edit.
- Clients that want one number per year must choose (for example, only `verified` records, or a given `typeOfFigure`).
- No database unique index backs rule 7, so two simultaneous identical requests could both pass the check. If that matters, add a unique index on (`village_id`, `reference_year`, `source_id`, `type_of_figure`) in a migration; it needs a non-null `type_of_figure` or a generated column because MySQL treats NULLs as distinct.
