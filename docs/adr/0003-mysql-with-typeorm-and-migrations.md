# 0003. MySQL with TypeORM, a base schema script plus migrations, raw SQL for selected queries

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
- `docker-compose.yml` runs **MySQL 8.4** with `utf8mb4`, and passes the backend the variables it
  reads (`DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE`).
- The team's base schema (`qaryati schema.sql`) and demo data (`qaryati_seed.sql`) are mounted into
  the MySQL container and load when its data volume is created for the first time.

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

1. **Versioned migrations only**, with `synchronize: false` in every environment
2. **A base schema script for the starting tables, then versioned migrations** for every later change
3. `synchronize: true` (the ORM changes the schema automatically at startup)

## Decision

- **Database: MySQL 8.4** with the InnoDB engine and character set **`utf8mb4`**, so Arabic and
  English text is stored correctly. The tables in the base schema use the MySQL 8 default collation
  **`utf8mb4_0900_ai_ci`** (the server default in Docker is `utf8mb4_unicode_ci`, which only applies to
  tables created without an explicit collation). Both make English comparisons ignore case.
- **ORM: TypeORM** through `@nestjs/typeorm`. Connection settings come from environment variables
  through `ConfigService`.
- **The starting tables come from the team's base schema script** (`qaryati schema.sql`), which
  MySQL runs when a new database volume is created. **Every change after that goes through versioned
  TypeORM migrations** (`src/core/database/migrations`), which are committed, reviewed and run at
  startup (`DB_MIGRATIONS_RUN`, each migration in its own transaction). `synchronize` stays `false`
  everywhere. Demo data comes from the seed script (`qaryati_seed.sql`), never from migrations.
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

Why a base schema script plus migrations, and not `synchronize`:

- `synchronize` can silently **drop columns and data** when an entity changes, and it leaves no record
  of what changed. That conflicts with the brief's emphasis on change history and data integrity.
- Migrations make schema changes reviewable in pull requests, reproducible in Docker, and identical in
  development, test and production-like environments.
- The base schema was written by the team as one SQL file before the backend existed, and the seed
  data depends on it. Loading it as is keeps one source of truth for the starting tables, instead of
  translating it into a large first migration. The cost is that the base script only runs on a new
  volume, so **after the first load the script is not edited**: every change is a new migration.

## Consequences

- **Positive:** the team keeps working on a familiar database and the existing schema. Integrity rules
  live in the database. Arabic partial-word search can use an index, and the audit trail is queryable
  JSON.
- **Negative / trade-offs:**
  - **DDL is not transactional in MySQL.** A migration that fails halfway can leave the schema
    partly changed. We keep migrations **small (one change each)** and run them on a fresh database in
    the test pipeline before merging.
  - **Arabic search needs normalisation.** We tested both collations on MySQL 8. With
    `utf8mb4_0900_ai_ci` (used by the schema tables), Arabic diacritics are **not** ignored, even
    in an exact comparison (`بتير` does not find `بِتّير`). With `utf8mb4_unicode_ci`, only `=`
    ignores them; `LIKE` and `FULLTEXT` do not. In both, alef forms are never unified (`ارطاس` does
    not find `أرطاس`). Search therefore uses a **normalised name column** (diacritics and tatweel
    removed, alef forms unified). The application fills it when a name is saved, and it is covered by
    the FULLTEXT index.
  - The `ngram` parser indexes 2-character tokens (MySQL default `ngram_token_size = 2`). One-letter
    searches are not supported and are rejected by validation.
  - Raw SQL is not checked by the TypeScript compiler. Every raw query must be covered by an
    integration test against a real MySQL database (from `feature/testing`).
  - Every schema change needs a migration, which is slower than `synchronize` at the start. We accept
    this for safety and traceability.
  - A database created from the base script plus migrations must match the entities. Because the
    script is SQL and the entities are TypeScript, a mismatch is not caught by the compiler; the
    integration tests against a real MySQL database catch it.
- **Follow-up:**
  - **Migrations:** add the `CHECK` constraints, the functional unique index for the preferred name,
    and a unique index on `verification (entity_type, entity_id)`.
  - **`feature/villages`:** add the normalised name column, the FULLTEXT `ngram` index and the raw
    search query.
  - **`feature/performance`:** capture `EXPLAIN ANALYZE` before and after each optimisation for the
    report.
