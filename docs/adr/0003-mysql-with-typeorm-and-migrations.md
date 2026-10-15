# 0003. MySQL with TypeORM, migrations only, raw SQL for selected queries

## Context

The brief makes a **relational database mandatory**, requires an **ORM**, and also asks for
**native/raw SQL** in selected data-access cases.

What the data needs:

- Many one-to-many and many-to-many relations around `village` (names, population records, events,
  landmarks, products, facilities, nearby villages), each optionally linked to a `source`.
- **Search** over Arabic and English names, including alternative and historical spellings, with
  filtering, sorting and pagination.
- An **audit trail** that stores the old and new values of changed records, and a **verification**
  record for any kind of entity.
- Integrity rules that the database itself should enforce, not only the code. For example, a
  population value cannot be negative, and a village has only one preferred name.
- Measurable query performance: we must find a bottleneck with k6, explain it, and show a before and
  after result.

The team has decided on **MySQL**. The code on `main` is aligned with that decision:

- `app.module.ts` uses `type: 'mysql'` with the `mysql2` driver, and the 17 entities use MySQL
  column types.
- `docker-compose.yml` runs **MySQL 8.4** with `utf8mb4` / `utf8mb4_unicode_ci`, and passes the
  backend the variables it reads (`DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`,
  `DB_DATABASE`).

## Options considered

Database:

1. **MySQL 8** (InnoDB)
2. **PostgreSQL 17**
3. SQLite (rejected immediately: weak concurrency for the write load test, and too different from a
   production setup)

ORM:

1. **TypeORM** with `@nestjs/typeorm`
2. **Prisma**
3. **MikroORM**

Schema management:

1. **Versioned migrations**, with `synchronize: false` in every environment
2. `synchronize: true` (the ORM changes the schema automatically at startup)

## Decision

- **Database: MySQL 8.4** with the InnoDB engine, character set **`utf8mb4`** and collation
  **`utf8mb4_unicode_ci`** (set on the server in Docker), so Arabic and English text is stored
  correctly and English comparisons
  ignore case.
- **ORM: TypeORM** through `@nestjs/typeorm`. Connection settings come from environment variables
  through `ConfigService`.
- **Schema changes only through versioned TypeORM migrations**, which are committed and reviewed.
  `synchronize` stays `false` everywhere (it already is). Seed and demo data are loaded by a separate
  seed script, never by migrations.
- **Raw SQL** is used deliberately, inside repositories, for:
  - village **search** (FULLTEXT matching across `village` and `village_name`, ranking, pagination in
    one query);
  - **population history and statistics** (ordering, aggregation and gap detection per village);
  - any query that k6 and `EXPLAIN ANALYZE` show to be a bottleneck.

  Raw SQL always uses **bound parameters** (`?` placeholders). We never build SQL by concatenating
  strings.

## Rationale

Why MySQL:

- **The team knows it, and the schema is already written for it.** All 17 entities load on MySQL 8
  without changes; we checked this by creating the full schema from the current entities. Switching
  database would mean rewriting the entities and slowing every branch down.
- **InnoDB** gives us what the domain needs: ACID transactions (a change and its audit entry are
  committed together), foreign keys with `CASCADE` / `SET NULL`, and row-level locking for concurrent
  edits.
- **MySQL 8 covers our modelling needs.** We tested each of these on MySQL 8:

| Need | How MySQL 8 handles it |
|---|---|
| Audit `old_value` / `new_value` | `JSON` column, queried with `->>` (for example `new_value->>'$.name'`) |
| Arabic / English name search | `FULLTEXT` index `WITH PARSER ngram`: finds partial words in Arabic (for example `لفت` → `لفتا`), which plain `LIKE '%…%'` cannot do with an index |
| Rules enforced by the database | `CHECK` constraints (enforced since 8.0.16), for example `reference_year BETWEEN 1500 AND 2100` |
| "Only one preferred name per village" | a **functional unique index** on `(IF(is_preferred, village_id, NULL))`. MySQL has no partial indexes, but this gives the same result |
| Performance analysis | `EXPLAIN ANALYZE` (shows real execution times) and `performance_schema` for the k6 report |

Why not PostgreSQL: it has some stronger features (partial indexes, transactional DDL, trigram search).
But MySQL 8 meets every requirement above, with the workarounds shown in the table. Switching would
cost us the existing schema work and the team's familiarity.

Why TypeORM:

- First-class NestJS integration (`TypeOrmModule.forFeature`, injectable repositories). This fits the
  module boundaries in ADR-0002: each module registers only its own entities.
- Decorator-based entity classes match NestJS style, and **all 17 entities are already written** with
  TypeORM.
- Raw SQL is easy to run next to the ORM (`dataSource.query(sql, params)` or a `QueryRunner` inside the
  same transaction), which meets the "ORM + native SQL" requirement cleanly.
- **Prisma** has an excellent developer experience. But it uses its own schema file and generated
  client instead of entity classes, so we would discard the existing entities, and per-module
  ownership of the schema is less natural. **MikroORM** has a strong unit-of-work model, but the team
  has no experience with it.

Why migrations and not `synchronize`:

- `synchronize` can silently **drop columns and data** when an entity changes, and it leaves no record
  of what changed. That conflicts with the brief's emphasis on change history and data integrity.
- Migrations make schema changes reviewable in pull requests, reproducible in Docker, and identical in
  development, test and production-like environments.

## Consequences

- **Positive:** the team keeps working on a familiar database and the existing schema. Integrity rules
  live in the database. Arabic partial-word search can use an index, and the audit trail is queryable
  JSON.
- **Negative / trade-offs:**
  - **DDL is not transactional in MySQL.** A migration that fails halfway can leave the schema
    partly changed. We keep migrations **small (one change each)** and run them on a fresh database in
    the test pipeline before merging.
  - **Arabic search needs normalisation.** We tested `utf8mb4_unicode_ci`. An exact comparison
    (`=`) ignores diacritics: `بتير` finds `بِتّير`. But `LIKE` and `FULLTEXT` do **not** ignore
    them, and alef forms are never unified (`ارطاس` does not find `أرطاس`). Search therefore uses a
    **normalised name column** (diacritics and tatweel removed, alef forms unified). The application
    fills it when a name is saved, and it is covered by the FULLTEXT index.
  - The `ngram` parser indexes 2-character tokens (MySQL default `ngram_token_size = 2`). One-letter
    searches are not supported and are rejected by validation.
  - Raw SQL is not checked by the TypeScript compiler. Every raw query must be covered by an
    integration test against a real MySQL database (from `feature/testing`).
  - Every schema change needs a migration, which is slower than `synchronize` at the start. We accept
    this for safety and traceability.
- **Follow-up:**
  - **`feature/core-config`:** validate the `DB_*` variables at startup, so a missing value fails
    fast with a clear message.
  - **`feature/database-schema`:** create the first migration from the current entities; add the
    `CHECK` constraints and the functional unique index for the preferred name.
  - **`feature/villages`:** add the normalised name column, the FULLTEXT `ngram` index and the raw
    search query.
  - **`feature/performance`:** capture `EXPLAIN ANALYZE` before and after each optimisation for the
    report.
