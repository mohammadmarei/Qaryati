# 0010. History and heritage: a dated timeline of events, and landmarks as one record per place

## Context

The brief asks for each village's history (a timeline of events) and its heritage sites and
landmarks, with sources, review and change history like every other kind of content. The team schema
already has both tables:

```sql
historical_events (id, village_id → village ON DELETE CASCADE, title_ar, title_eng,
                   description_ar, description_eng, event_date DATE NULL,
                   source_id → sources ON DELETE SET NULL, created_at, updated_at)
landmarks         (id, village_id → village ON DELETE CASCADE, name_ar, name_eng, type,
                   description_ar, description_eng, images VARCHAR(255) NULL,
                   source_id → sources ON DELETE SET NULL, created_at, updated_at)
```

What the data looks like in practice:

- Many events are known only from a description ("for centuries", "in the late 19th century"). Their
  date is unknown, not zero.
- References disagree on dates. [ADR-0008](0008-conflicting-and-incomplete-data.md) fixed the conflict
  key for events: **village + same title**, conflicting when the dates differ.
- A landmark is a place. Two references describing the same convent are two citations of one place,
  not two places.
- The seed data writes landmark types in snake_case (`religious_site`, `archaeological_site`) and keeps
  one image path per landmark (`/uploads/landmarks/battir-station.jpg`).

## Decision

1. **One module, `history-heritage`,** owns both tables (architecture document, section 3). It follows
   the same layering as `population` and `economy-facilities`: controller, service, repository, DTOs,
   pure rule functions. It depends only on `core`, `common`, `audit-log` and the public API of
   `sources-provenance`.
2. **Routes** follow the API conventions: the list and create endpoints are nested under the village
   (`/villages/:villageId/historical-events`, `/villages/:villageId/landmarks`), an existing record is
   addressed by its own id. Reading is public; writing uses the permission policy
   (`historical-event`, `landmark`).
3. **Event dates:**
   - optional; missing means `null` and is shown as "not documented" (ADR-0008, decision 7);
   - written as `YYYY-MM-DD`; it must be a real calendar day, from year 1000 (the lower limit of MySQL
     `DATE`), and not in the future (`400` on `eventDate`);
   - the default list order is a timeline: oldest first, **undated events last** in either direction;
   - `fromYear`/`toYear` filter on the date column directly (no `YEAR()` call) and keep only dated
     events; `fromYear` after `toYear` is a `400`.
4. **Event duplicates and conflicts:**
   - the same village, title, date and source is stored once (`409 HISTORICAL_EVENT_DUPLICATE`);
   - the same title with a different date is kept as a second record and both are returned with
     `conflicting: true`. The API never picks a winner; a reviewer does (ADR-0008, decision 5).
5. **Landmarks:**
   - one record per place: the same village, Arabic name and type is a `409 LANDMARK_DUPLICATE`, even
     with another source;
   - `type` is lowercase snake_case, as in the seed data; input is lowercased and trimmed before it is
     validated, so `Religious_Site` is accepted and stored as `religious_site`;
   - the `images` column holds **one** image and is exposed as `imageUrl`. It must be an http(s) URL or
     a path on this server starting with `/`; anything else (for example `javascript:`) is a `400`.
     `null` means no image, and the frontend shows a text-only card.
6. **Sources are optional for both.** They are descriptive text, not figures, so ADR-0008 decision 8
   ("numbers need a source") does not apply. Every new or changed record goes to the review queue as
   `pending` anyway, and every change is written to the audit log in the same transaction
   ([ADR-0006](0006-audit-log-in-the-same-transaction.md)).

## Rationale

- Keeping the date nullable instead of inventing a day (for example `01-01`) is the only honest
  option for undated events, and it is what ADR-0008 requires.
- Putting undated events last keeps the timeline readable: a page should not start with "date unknown".
- Treating a landmark as one place avoids two cards for the same convent on the village page. Citing
  another reference does not need a second record.
- A whitelist pattern for image URLs is safer than storing any string: the value ends up in an `<img>`
  tag on public pages.

## Consequences

- **Positive:** the village page gets a timeline and heritage cards with the same review, source and
  audit behaviour as the rest of the content. Conflicting dates are visible instead of silently
  overwritten.
- **Negative / limits:**
  - Only full dates can be stored. An event known to the year only is stored as `YYYY-01-01` or left
    undated and described in the text. Storing the precision (year, month, day) needs a new column and
    a migration.
  - Events before year 1000 cannot be dated in the column.
  - One image per landmark. A gallery needs a separate table.
  - Searching titles uses `LIKE '%…%'`, which is fine for the few dozen events of one village but would
    not scale to searching all villages at once.
- **Follow-up:**
  - The village profile (`village-profile`, owned with `feature/performance`) reads events and
    landmarks through `HistoricalEventsService` and `LandmarksService`.
  - **Done (November 2026):** cultural characteristics (crafts, foods, agricultural practices, customs)
    were added to this module as `cultural_practices`, through a migration since the team schema had no
    table for them. They follow the landmark rules: one record per village, category and name (409),
    optional source, review and audit in the same transaction; the category is a fixed list that the
    database also checks.
  - The frontend renders the timeline and the landmark cards from these endpoints.
