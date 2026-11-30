# Database design (ERD)

The database is **MySQL 8.4** ([ADR-0003](../adr/0003-mysql-with-typeorm-and-migrations.md)). The tables
come from the team's base schema (`qaryati schema.sql`); later changes go through migrations in
`backend/src/core/database/migrations`. This page describes the schema as it is on `main` after the
migrations: 18 tables, all `InnoDB`, character set `utf8mb4`.

## 1. Overview

![Tables grouped by module, with the main relations](diagrams/02-erd-overview.png)

Each group is owned by one backend module (architecture document, section 4.1). Solid arrows are foreign
keys from a parent to its children. Dotted arrows are optional links: a record *may* cite a source, and
the verification and audit tables point to records of any type without a foreign key (section 4).

| Group | Tables | Module |
|---|---|---|
| Village core | `governorate`, `village`, `village_name`, `village_relations` | `villages`, `geography` |
| Village content | `population_records`, `historical_events`, `landmarks`, `agricultural_products`, `village_agricultural_products`, `economic_activities`, `facilities` | `population`, `history-heritage`, `economy-facilities` |
| Data quality | `sources`, `verification`, `audit_logs` | `sources-provenance`, `audit-log` |
| Accounts | `users`, `roles`, `user_roles` | `users` (used by `auth`) |

## 2. Full ERD

![Every table with its columns and keys](diagrams/01-erd.png)

`PK` primary key, `FK` foreign key, `UK` unique. Crow's-foot ends show the cardinality: `||` exactly one,
`|o` zero or one, `o{` zero or many.

The diagram sources are Mermaid, so they render on GitHub as well:

<details>
<summary>Mermaid source of the full ERD</summary>

```mermaid
erDiagram
  governorate ||--o{ village : "contains"
  village ||--o{ village_name : "is called"
  village ||--o{ village_relations : "is near (village_id)"
  village ||--o{ village_relations : "is near (related_village_id)"
  village ||--o{ population_records : "has"
  village ||--o{ historical_events : "has"
  village ||--o{ landmarks : "has"
  village ||--o{ cultural_practices : "has"
  village ||--o{ village_agricultural_products : "grows"
  agricultural_products ||--o{ village_agricultural_products : "grown in"
  village ||--o{ economic_activities : "has"
  village ||--o{ facilities : "has"

  sources |o--o{ village_name : "cites"
  sources |o--o{ village_relations : "cites"
  sources |o--o{ population_records : "cites"
  sources |o--o{ historical_events : "cites"
  sources |o--o{ landmarks : "cites"
  sources |o--o{ cultural_practices : "cites"
  sources |o--o{ village_agricultural_products : "cites"
  sources |o--o{ economic_activities : "cites"
  sources |o--o{ facilities : "cites"

  users ||--o{ user_roles : "has"
  roles ||--o{ user_roles : "given to"
  users |o--o{ verification : "verified_by"
  users |o--o{ audit_logs : "made change"

  governorate {
    int id PK
    varchar name "Arabic, required"
    varchar name_eng
    text description
  }
  village {
    int id PK
    varchar current_name "required"
    varchar english_name
    text name_origin_ar
    text name_origin_eng
    text arabic_description
    text eng_description
    text historical_overview_ar
    text historical_overview_eng
    decimal latitude "9,6"
    decimal longitude "9,6"
    decimal elevation_meters
    decimal land_area_dunums
    int governorate_id FK
    varchar administrative_area
    varchar record_status
    varchar image
    varchar alt_image
    varchar light
    varchar feature_to_homepage
    timestamp created_at
    timestamp updated_at
    text search_text "normalised names, FULLTEXT ngram"
  }
  village_name {
    int id PK
    int village_id FK
    varchar ar_name "required"
    varchar eng_name
    varchar name_type
    tinyint is_preferred
    text meaning
    int source_id FK
    timestamp created_at
  }
  village_relations {
    int id PK
    int village_id FK
    int related_village_id FK
    decimal distance_km
    text description
    int source_id FK
  }
  population_records {
    int id PK
    int village_id FK
    smallint reference_year "required"
    int population "required, unsigned"
    varchar type_of_figure
    text notes
    int source_id FK
    timestamp created_at
    timestamp updated_at
  }
  historical_events {
    int id PK
    int village_id FK
    varchar title_ar "required"
    varchar title_eng
    text description_ar
    text description_eng
    date event_date
    int source_id FK
    timestamp created_at
    timestamp updated_at
  }
  landmarks {
    int id PK
    int village_id FK
    varchar name_ar "required"
    text name_eng
    varchar type
    text description_ar
    text description_eng
    varchar images
    int source_id FK
    timestamp created_at
    timestamp updated_at
  }
  cultural_practices {
    int id PK
    int village_id FK
    varchar category "checked list"
    varchar name_ar "required"
    varchar name_eng
    text description_ar
    text description_eng
    int source_id FK
    timestamp created_at
    timestamp updated_at
  }
  agricultural_products {
    int id PK
    varchar name_ar "required"
    varchar name_eng
    text description_ar
    text description_eng
  }
  village_agricultural_products {
    int village_id PK, FK
    int product_id PK, FK
    int source_id FK
  }
  economic_activities {
    int id PK
    int village_id FK
    text name_ar
    text name_eng
    int source_id FK
    timestamp created_at
  }
  facilities {
    int id PK
    int village_id FK
    varchar name_ar "required"
    varchar name_eng
    varchar type
    varchar count
    int source_id FK
    timestamp created_at
    timestamp updated_at
  }
  sources {
    int id PK
    varchar title "required"
    varchar author
    varchar organization
    varchar url
    varchar source_type
    date publication_date
    datetime accessed_at
    text reference
    text notes_ar
    text notes_eng
    text related_villages
    timestamp created_at
  }
  verification {
    int id PK
    varchar entity_type "which table"
    int entity_id "which row"
    varchar status "pending, verified, rejected"
    text notes
    int verified_by FK
    datetime verified_at
  }
  audit_logs {
    int id PK
    int users_id FK
    varchar entity_type "which table"
    int entity_id "which row"
    varchar action
    json old_value
    json new_value
    timestamp created_at
  }
  users {
    int id PK
    varchar email UK
    varchar full_name
    varchar password_hash
    tinyint is_enabled
    timestamp created_at
    timestamp updated_at
  }
  roles {
    int id PK
    varchar name UK
    text description
  }
  user_roles {
    int users_id PK, FK
    int roles_id PK, FK
  }
```

</details>

## 3. Relations and what happens on delete

| Child table | Column | Parent | On delete of the parent | Meaning |
|---|---|---|---|---|
| `village` | `governorate_id` | `governorate` | `SET NULL` | The village stays, without a governorate |
| `village_name` | `village_id` | `village` | `CASCADE` | Names belong to the village |
| `village_relations` | `village_id`, `related_village_id` | `village` (twice) | `CASCADE` | A "nearby" link between two villages, with distance |
| `population_records` | `village_id` | `village` | `CASCADE` | Population figures over the years |
| `historical_events` | `village_id` | `village` | `CASCADE` | Timeline events |
| `landmarks` | `village_id` | `village` | `CASCADE` | Heritage sites |
| `cultural_practices` | `village_id` | `village` | `CASCADE` | Crafts, foods, agricultural practices, customs (added by a migration; `CHECK` on the category) |
| `village_agricultural_products` | `village_id`, `product_id` | `village`, `agricultural_products` | `CASCADE` | Many-to-many: which village grows which crop |
| `economic_activities` | `village_id` | `village` | `CASCADE` | Local economy |
| `facilities` | `village_id` | `village` | `CASCADE` | Schools, clinics, mosques … |
| `village_name`, `village_relations`, `population_records`, `historical_events`, `landmarks`, `cultural_practices`, `village_agricultural_products`, `economic_activities`, `facilities` | `source_id` | `sources` | `SET NULL` | The source a record cites (optional) |
| `user_roles` | `users_id`, `roles_id` | `users`, `roles` | `CASCADE` | Many-to-many: roles of a user |
| `verification` | `verified_by` | `users` | `SET NULL` | Who decided the review |
| `audit_logs` | `users_id` | `users` | `SET NULL` | Who made the change |

Two points about deleting:

- **Deleting a village deletes all of its content** (`CASCADE`), so it is an admin-only action in the
  permission policy ([ADR-0004](../adr/0004-permission-policy-and-verification-workflow.md)).
- **Deleting a source would silently erase citations** (`SET NULL`). The API therefore refuses to delete
  a source that is still cited (`409 SOURCE_IN_USE`) and lists where it is used.

## 4. Records of any type: `verification` and `audit_logs`

Both tables refer to a record with two columns, `entity_type` (which table, using the resource names of
the permission policy, e.g. `source`, `population-record`) and `entity_id` (which row). This is a
*polymorphic* reference, so MySQL cannot enforce it with a foreign key.

- **Why:** one review queue and one change history for every kind of data, instead of a `verified`
  column and a history table per content table.
- **How integrity is kept:** only the module that owns a record writes its verification and audit rows,
  inside the same transaction as the record itself, and it removes the verification row when the record
  is deleted ([ADR-0004](../adr/0004-permission-policy-and-verification-workflow.md),
  [ADR-0006](../adr/0006-audit-log-in-the-same-transaction.md)). Audit rows are kept after a delete on
  purpose: they are the history.
- **Indexes:** both tables have an index on (`entity_type`, `entity_id`), so "the status / history of
  this record" is an index lookup.

## 5. Design notes

- **Bilingual text** is stored as pairs of columns (`name_ar` / `name_eng`, `description_ar` /
  `description_eng`, …), so each language can be edited, searched and verified separately.
- **Names:** `village.current_name` is the main name; `village_name` holds every other name (historical,
  alternative spellings) with its type, meaning and source, and an `is_preferred` flag (at most one preferred name per village, enforced by a unique index).
- **Population is a history, not a number:** one row per village, year, source and kind of figure.
  Different sources may disagree; both rows are kept (strategy:
  [ADR-0008](../adr/0008-conflicting-and-incomplete-data.md)).
- **Coordinates:** `village.latitude` / `longitude` are `DECIMAL(9,6)` (about 10 cm precision) and
  `elevation_meters` is `DECIMAL(8,2)`. The external geo provider can suggest both
  ([ADR-0007](../adr/0007-external-geo-provider-port-adapter.md)).
- **Provenance everywhere:** every content table has a nullable `source_id`, so each fact can cite where
  it comes from.
- **Search:** a migration adds `village.search_text`, the village's names normalised (no diacritics or
  tatweel, one form of alef) and kept in sync by the application, with a `FULLTEXT` index using the
  `ngram` parser, so partial Arabic and English names are found through the index
  ([ADR-0011](../adr/0011-performance-search-and-village-profile.md)).
- **JSON** is used only where the shape varies by record type: `audit_logs.old_value` / `new_value`.

## 6. Known gaps (candidates for migrations)

The base schema does not yet enforce these rules in the database. The application checks them today;
adding them as constraints would protect the data from scripts and concurrent requests too.

| Rule | Today | Possible constraint |
|---|---|---|
| One verification row per record | Service keeps one row | `UNIQUE (entity_type, entity_id)` on `verification` |
| The same population figure is stored once | Service check (`409 POPULATION_DUPLICATE`) | `UNIQUE (village_id, reference_year, source_id, type_of_figure)` |
| A village is not linked to itself, and each pair once | Not enforced | `CHECK (village_id <> related_village_id)` and `UNIQUE (village_id, related_village_id)` |
| Valid ranges (year, coordinates, distance ≥ 0) | DTO validation | `CHECK` constraints (enforced since MySQL 8.0.16) |
| Known values for `record_status`, `verification.status`, `source_type` | DTO validation | `CHECK (… IN (…))` |

Two columns may also be worth revisiting with the team: `sources.related_villages` (free text, while the
links between villages and sources already live in the `source_id` columns) and `facilities.count`
(`VARCHAR`, so counts cannot be summed or compared).

Already enforced by migrations: **one preferred name per village** (functional unique index
`uq_vn_one_preferred` on `(IF(is_preferred, village_id, NULL))`) and the **category of a cultural practice**
(`CHECK` constraint `chk_cp_category`).
