# 0011. Performance: single-query FULLTEXT search, and a cached village profile

## Context

The brief asks us to find a bottleneck with k6, explain it, and show a before and after result
(ADR-0003). Reads dominate the traffic: visitors search for villages and open village pages.

With a large synthetic dataset (20,000 villages, 60,000 names, 160,000 population records) and 20
concurrent users, k6 showed (full numbers in the [performance report](../performance/README.md)):

- **Search** was the bottleneck: p95 934 ms, 24 requests/s. `EXPLAIN ANALYZE` showed a table scan of
  every village plus a dependent subquery on `village_name` that ran 17,507 times per request, done twice
  (page and count).
- **The village page** was fast enough (p95 117 ms) but cost 8 requests and about 35 queries per view,
  for data that changes rarely.

## Options considered

Search:

1. Keep `LIKE '%…%'`, add B-tree indexes on the name columns: does not help, a leading `%` cannot use
   them.
2. **FULLTEXT `ngram` index on a normalised name column** (planned in ADR-0003 for `feature/villages`).
3. An external search engine (Elasticsearch, Meilisearch): another service to run and keep in sync; not
   justified for 20,000 rows.

Search pagination:

1. TypeORM `getManyAndCount`: two full-text searches per request.
2. **One raw query with `COUNT(*) OVER ()`**: one search returns the page ids and the total.
3. Drop the total (only "next page"): changes the API contract the frontend uses.

Village page:

1. Keep one request per section: simple, but many round trips and repeated village checks.
2. **A read-only `village-profile` endpoint composing the section services, with a short TTL cache.**
3. A denormalised profile table updated on every write: fastest reads, but every module would have to
   write to it, which breaks the module boundaries (architecture document, section 3).
4. A shared cache (Redis): needed only with several API instances; one instance runs today.

## Decision

1. **Search** uses `MATCH(search_text) AGAINST (? IN BOOLEAN MODE)` over `ft_village_search` (built in
   `feature/villages-search`), and one raw query returns ids, ranking score and `COUNT(*) OVER ()`.
   The page's full rows are read by primary key. A count query runs only past the last page, where no
   row carries the total. All values are bound parameters; the sort column comes from a whitelist.
2. **`GET /villages/:id/profile`** returns the village with its names and governorate, the first 100
   items of each section (population, events, landmarks, facilities, economic activities, crops) and the
   list of missing fields (ADR-0008, decision 10).
   - It calls the public services of the content modules and owns no table.
   - Results are kept in an in-memory LRU cache (`TtlCache`, moved from the geo module to `common`) for
     **30 seconds**, at most 1,000 villages. Concurrent loads of the same village are merged. Errors are
     not cached.
   - The response carries `Cache-Control: public, max-age=30` (only on success) and `X-Cache: HIT|MISS`.
   - The section endpoints stay uncached; editors use them and see changes at once.
3. **Load tests** live in `perf/` (k6 scripts, the large seed and its cleanup) and run with rate
   limiting turned off.

## Rationale

- The FULLTEXT index turns a scan of every village into an index lookup of the matching ones: the
  search SQL for a common word went from 170 ms to 5.5 ms.
- Counting with a window function costs almost nothing once the matches are found; a second query
  repeats the whole phrase search (258 ms → 145 ms for a word that matches every village).
- Village pages are read far more than written, and a few villages get most visits. A 30 s TTL keeps the
  cache simple (no invalidation code across modules), bounds staleness, and still serves popular pages
  from memory: median page time 96 ms → 3 ms, 201 → 1,117 pages/s.

## Consequences

- **Positive:** search p95 934 ms → 454 ms and 4× the throughput; village page average 99 ms → 18 ms
  and 5.6× the throughput; one request per page for the frontend.
- **Negative / limits:**
  - The profile may be up to 30 s old. Acceptable for public pages; editors use the section endpoints.
  - The cache is per process. With several API instances each has its own copy; then use a shared cache
    or a shorter TTL.
  - Searches for words that match nearly every village still rank all of them (about 150 ms of database
    time with 20,000 matches). The index cannot avoid ranking every match.
  - The search query is raw SQL, so the compiler does not check it; it is covered by the live test
    against MySQL in this branch and needs an integration test (`feature/testing`).
- **Follow-up:**
  - The frontend village page uses `/villages/:id/profile` instead of the eight section requests.
  - `feature/testing`: integration tests against MySQL for the search query and the profile.
  - Rerun `perf/` after large data or schema changes and update the report.
