# Performance report

Owner: Person 1 (`feature/performance`). Decisions: [ADR-0011](../adr/0011-performance-search-and-village-profile.md).
Raw k6 summaries and `EXPLAIN ANALYZE` output: [`perf/results/`](../../perf/results). How to run the tests:
[`perf/README.md`](../../perf/README.md).

## Summary

| Scenario | Before | After | Change |
|---|---|---|---|
| Village search, p95 | 934 ms | **454 ms** | −51 % |
| Village search, average | 814 ms | **204 ms** | −75 % |
| Village search, throughput | 24 req/s | **98 req/s** | ×4.0 |
| Search SQL for a common word (`بيت`), database time | 170 ms (page 81 + count 89) | **5.5 ms** (one query) | ×31 |
| Village page, average | 99 ms (8 requests) | **18 ms** (1 request) | −82 % |
| Village page, median | 96 ms | **3 ms** | ×32 |
| Village page, throughput | 201 pages/s | **1,117 pages/s** | ×5.6 |
| Population write, p95 (no change, checked under load) | — | 31 ms at 375 writes/s | — |

The bottleneck was the village search: a table scan of every village with a dependent subquery per row.
It is replaced by a FULLTEXT `ngram` index on normalised names, and page plus total come from one query.
The village page needed eight requests and about 35 queries; it is now one request, served from a
30-second cache for popular villages.

## Test setup

- **Machine:** Windows 11 laptop, Docker Desktop. MySQL 8.4 (`innodb_buffer_pool_size` 128 MB, the image
  default) and the API in one container each, k6 0.54 in a third container on the same Docker network.
  Absolute numbers depend on the laptop; the before/after comparisons ran on the same machine,
  minutes apart, with the same data.
- **Data:** [`perf/seed/seed-large.sql`](../../perf/seed/seed-large.sql), synthetic, not real:
  20,008 villages, 60,015 names, 160,024 population records, 60,016 events, 20,008 landmarks. Names are
  built from common prefixes (بيت, دير, كفر, خربة …), so search terms match many villages, as they do in
  real data.
- **Load:** 20 virtual users without think time for 30 s (10 for writes). Rate limiting is turned off
  for the test (`RATE_LIMIT_ENABLED=false`); otherwise one k6 machine is throttled at 300 requests a
  minute, which is the limit working as intended, not a performance result.
- **Target** (k6 thresholds): p95 under 500 ms for search, under 800 ms for a whole village page,
  under 1 % errors.

## 1. Village search: the bottleneck

[`perf/k6/search.js`](../../perf/k6/search.js) sends a mix of 20 search terms: common prefixes
(`بيت`, `deir`), full names, English, historical names and a term with no result.

### Before: `LIKE '%…%'` with `EXISTS` over the names

| p95 | average | throughput | errors |
|---|---|---|---|
| 934 ms | 814 ms | 24.4 req/s | 0 % |

`EXPLAIN ANALYZE` of the page query for `بيت` ([full output](../../perf/results/explain-search-before.txt)):

```
-> Limit: 20 row(s)  (actual time=80.8..80.8 rows=20 loops=1)
  -> Sort: village.current_name, village.id, limit input to 20 row(s) per chunk
    -> Filter: ((current_name like '%بيت%') or (english_name like '%بيت%') or exists(select #2))
                                                        (actual time=0.129..80.2 rows=2502 loops=1)
      -> Table scan on village                         (actual time=0.0828..5.49 rows=20008 loops=1)
      -> Select #2 (subquery in condition; dependent)
        -> Filter: ((vn.ar_name like '%بيت%') or (vn.eng_name like '%بيت%'))  (loops=17507)
          -> Index lookup on vn using idx_vn_village (village_id=village.id)  (rows=3 loops=17507)
```

**Why it is slow:**

1. A pattern that starts with `%` cannot use a B-tree index, so MySQL reads **all 20,008 villages**.
2. For every village whose own names do not match, the `EXISTS` subquery runs again: **17,507 times**
   per request, each reading the village's 3 alternative names.
3. The count for pagination (`getManyAndCount`) repeats the same scan: 89 ms more.

Together that is about 170 ms of database work per request. Twenty users at once queue behind each
other, which is why the average is 814 ms. The cost grows linearly with the number of villages and names.

### Step 1: FULLTEXT `ngram` index on normalised names (`feature/villages-search`)

ADR-0003 had planned this for the villages module. A `village.search_text` column holds the current,
English and all alternative names, normalised (diacritics and tatweel removed, alef forms unified), and
is covered by `FULLTEXT … WITH PARSER ngram`. The search term is normalised the same way and sent as a
boolean phrase query, so `بتي` finds بتير, `بِتّير` finds بتير and `ارطاس` finds أرطاس, which `LIKE`
could not do either.

| p95 | average | throughput |
|---|---|---|
| 860 ms | 367 ms | 54.1 req/s |

The average halved and the throughput doubled, but p95 barely moved. Timing every term alone showed
why: most took 30–90 ms, but words that match almost every village (`khirbet` matches all 20,000
through their historical names, `Village 777` contains `village`) took 200–260 ms. `EXPLAIN ANALYZE`
showed the index working (`Full-text index search on village using ft_village_search`), but timing the
exact queries the API sends showed **two** full-text searches per request: page 150 ms + count 108 ms for
`khirbet`. TypeORM's `getManyAndCount` runs the search once for the page and again for the count.

### Step 2: page and total in one query (`feature/performance`)

ADR-0003 asks for "ranking, pagination in one query". `COUNT(*) OVER ()` returns the total of the same
match set the page is cut from, so the phrase search runs once. Only ids and scores leave that step; the
20 villages of the page are then read by primary key.

| Query (database time, best of 3) | `بيت` (2,502 matches) | `khirbet` (20,000 matches) |
|---|---|---|
| LIKE + EXISTS, page + count | 170 ms | — |
| FULLTEXT, page + count (two queries) | 21 + 16 = 37 ms | 150 + 108 = 258 ms |
| FULLTEXT, one query with `COUNT(*) OVER ()` | **20 ms** | **145 ms** |

`EXPLAIN ANALYZE` of the final query ([full output](../../perf/results/explain-search-final.txt)):

```
-> Limit: 20 row(s)  (actual time=5.47..5.47 rows=20 loops=1)
  -> Sort: m.score DESC, m.id, limit input to 20 row(s) per chunk
    -> Table scan on m  -> Materialize                (rows=2502)
      -> Window aggregate with buffering: count(0) OVER ()
        -> Filter: (match v.search_text against ('+"بيت"' in boolean mode))
          -> Full-text index search on v using ft_village_search   (actual time=0.337..3.69 rows=2502)
```

No table scan and no dependent subquery: the index returns exactly the 2,502 matching villages.

**After:**

| p95 | average | median | throughput | errors |
|---|---|---|---|---|
| **454 ms** | **204 ms** | 159 ms | **97.6 req/s** | 0 % |

The threshold (p95 < 500 ms) now passes. The remaining tail comes from the few terms that match every
village; their cost is ranking 20,000 rows, which no index avoids. A short result cache would remove it
for repeated searches, but search terms vary much more than village pages, so it was not added.

## 2. Village page: many requests per page

[`perf/k6/village-page.js`](../../perf/k6/village-page.js) opens village pages, 80 % of them among 200
popular villages. The page needs the village with its names, population, events, landmarks,
facilities, economic activities and crops.

### Before: one request per section

The browser sends 8 requests in parallel. Each section checks that the village exists, reads its page,
counts it, reads its review statuses and, for population, facilities and events, runs the conflict
query: about 35 queries per page.

| page time p95 | average | median | pages/s | requests/s |
|---|---|---|---|---|
| 117 ms | 99 ms | 96 ms | 200.9 | 1,607 |

### After: `GET /villages/:id/profile` with a 30 s cache

The new `village-profile` module composes the same section services (so sorting, conflict flags and
review status stay in their modules), runs them in parallel, and keeps the result for 30 seconds in an
in-memory LRU cache. Concurrent requests for the same uncached village share one load, so a burst of
visitors does not run the queries many times. The response says `X-Cache: HIT|MISS` and
`Cache-Control: public, max-age=30`. It also lists what is not documented yet (`missing`, ADR-0008).

| page time p95 | average | median | pages/s |
|---|---|---|---|
| **81 ms** | **18 ms** | **3 ms** | **1,117** |

A cached page takes about 3 ms. p95 is set by first visits to the 20 % of unpopular villages, which
still run the full composition (about 20–50 ms alone).

## 3. Writes under load

[`perf/k6/write.js`](../../perf/k6/write.js): 10 contributors add population figures to random
villages. Every write runs in a transaction with its review entry and its audit log entry (ADR-0006).

| p95 | average | writes/s | errors |
|---|---|---|---|
| 31 ms | 26 ms | 374.8 | 0 % (8 answers were `409`, an exact duplicate figure, which is correct) |

No change was needed.

## What was not changed, and why

- **No index on `village.current_name`** for the default list order: a page of the unfiltered list
  (20,000 villages sorted by name) answers in about 30 ms, so it was not a bottleneck.
- **No search result cache:** see the end of section 1.
- **Cache invalidation:** a changed record shows on the profile after at most 30 seconds; the section
  endpoints are never cached and show it at once. With one API instance, an in-process cache is
  enough; several instances would need a shared cache (for example Redis) or a shorter TTL.

## Reproducing

See [`perf/README.md`](../../perf/README.md). In short: load the large dataset, start the API with
`RATE_LIMIT_ENABLED=false`, run the three k6 scripts, and remove the data with
`perf/seed/cleanup-large.sql`.
