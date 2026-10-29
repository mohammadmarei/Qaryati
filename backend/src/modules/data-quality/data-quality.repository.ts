import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { toSkipTake, type PageRequest } from '../../common';
import { PALESTINE_BOUNDS } from '../geo-provider';
import {
  DISTANCE_CONFLICT_RATIO,
  DISTANCE_TOLERANCE_KM,
  DISTANCE_TOO_LONG_RATIO,
  POPULATION_JUMP_FACTOR,
  type CheckName,
  type ConflictStatus,
  type ConflictType,
  type MissingField,
} from './data-quality-rules';

/*
 * Read-only reports over the content tables, in raw SQL (ADR-0003, ADR-0008).
 *
 * This module never writes content: fixes go through the owning module's API
 * (and so through review and the audit log). Reading the tables directly lets
 * one grouped query find every conflict across all villages, which the content
 * modules' per-village services cannot do without loading every record.
 *
 * Every value from the request is a bound parameter (`?`). The only SQL built
 * from code is chosen from fixed, whitelisted fragments.
 */

type Row = Record<string, unknown>;

export interface ConflictGroupRow {
  type: ConflictType;
  villageId: number;
  k1: string;
  k2: string;
  open: boolean;
}

export interface ConflictMemberRow {
  type: ConflictType;
  villageId: number;
  k1: string;
  k2: string;
  recordId: number;
  value: number | string;
  sourceId: number | null;
  sourceTitle: string | null;
  verificationId: number | null;
  verificationStatus: string | null;
  auditAction: string | null;
  auditUserId: number | null;
  auditUserName: string | null;
  auditAt: Date | string | null;
}

export interface IssueRow {
  check: CheckName;
  villageId: number;
  recordType: 'village' | 'population-record' | 'village-relation';
  recordId: number;
  details: Record<string, unknown>;
}

export interface IncompleteRow {
  villageId: number;
  name: string | null;
  governorateId: number | null;
  missing: MissingField[];
}

/**
 * One query per conflict type: a row per fact that has more than one value.
 *
 * Two steps, so it stays fast on large tables: the inner GROUP BY finds the facts with several values
 * from the content table alone; only for those few facts does a correlated subquery join the review
 * status, to tell whether more than one value is still in play (`is_open`).
 */
/**
 * The grouped queries are combined with UNION ALL, and their text columns come from tables with
 * different collations; one explicit collation for the key columns makes them compatible.
 */
const K = (expr: string) => `CAST(${expr} AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_bin`;

const NOT_REJECTED = "COALESCE(v.status, 'pending') <> 'rejected'";

const CONFLICT_GROUPS: Record<ConflictType, string> = {
  'population-record': `
    SELECT 'population-record' AS type, g.village_id, g.reference_year AS k1, g.kind AS k2,
           (SELECT COUNT(DISTINCT p.population)
              FROM population_records p
              LEFT JOIN verification v ON v.entity_type = 'population-record' AND v.entity_id = p.id
             WHERE p.village_id = g.village_id AND p.reference_year = g.reference_year
               AND COALESCE(p.type_of_figure, '') = g.kind AND ${NOT_REJECTED}) > 1 AS is_open
      FROM (SELECT village_id, reference_year, COALESCE(type_of_figure, '') AS kind
              FROM population_records
             WHERE (? IS NULL OR village_id = ?)
             GROUP BY village_id, reference_year, COALESCE(type_of_figure, '')
            HAVING COUNT(DISTINCT population) > 1) g`,
  'historical-event': `
    SELECT 'historical-event' AS type, g.village_id, g.title_ar AS k1, '' AS k2,
           (SELECT COUNT(DISTINCT h.event_date)
              FROM historical_events h
              LEFT JOIN verification v ON v.entity_type = 'historical-event' AND v.entity_id = h.id
             WHERE h.village_id = g.village_id AND h.title_ar = g.title_ar AND h.event_date IS NOT NULL
               AND ${NOT_REJECTED}) > 1 AS is_open
      FROM (SELECT village_id, title_ar
              FROM historical_events
             WHERE event_date IS NOT NULL AND (? IS NULL OR village_id = ?)
             GROUP BY village_id, title_ar
            HAVING COUNT(DISTINCT event_date) > 1) g`,
  // The same pair in either direction is one fact; distances conflict above the ratio.
  'village-relation': `
    SELECT 'village-relation' AS type, g.a AS village_id, g.a AS k1, g.b AS k2,
           (SELECT MAX(r.distance_km) - MIN(r.distance_km) > ${DISTANCE_CONFLICT_RATIO} * MIN(r.distance_km)
              FROM village_relations r
              LEFT JOIN verification v ON v.entity_type = 'village-relation' AND v.entity_id = r.id
             WHERE LEAST(r.village_id, r.related_village_id) = g.a AND GREATEST(r.village_id, r.related_village_id) = g.b
               AND r.distance_km IS NOT NULL AND ${NOT_REJECTED}) AS is_open
      FROM (SELECT LEAST(village_id, related_village_id) AS a, GREATEST(village_id, related_village_id) AS b
              FROM village_relations
             WHERE distance_km IS NOT NULL AND village_id <> related_village_id
               AND (? IS NULL OR village_id = ? OR related_village_id = ?)
             GROUP BY LEAST(village_id, related_village_id), GREATEST(village_id, related_village_id)
            HAVING MAX(distance_km) - MIN(distance_km) > ${DISTANCE_CONFLICT_RATIO} * MIN(distance_km)) g`,
};

const villageParams = (type: ConflictType, villageId: number | null) =>
  type === 'village-relation' ? [villageId, villageId, villageId] : [villageId, villageId];

/** The latest audit entry of a record, joined by its id (index on entity_type, entity_id). */
const LAST_CHANGE = (entityType: string, alias: string) => `
  LEFT JOIN audit_logs a ON a.id = (
    SELECT MAX(a2.id) FROM audit_logs a2 WHERE a2.entity_type = '${entityType}' AND a2.entity_id = ${alias}.id)
  LEFT JOIN users u ON u.id = a.users_id`;

const MEMBER_COLUMNS = `
  s.id AS source_id, s.title AS source_title, v.id AS verification_id, v.status AS verification_status,
  a.action AS audit_action, a.users_id AS audit_user_id, u.full_name AS audit_user_name, a.created_at AS audit_at`;

const B = PALESTINE_BOUNDS;

/** One SELECT per plausibility check, all with the same columns. */
const CHECK_QUERIES: Record<CheckName, { sql: string; params: (villageId: number | null) => unknown[] }> = {
  'coordinates-outside-region': {
    sql: `
      SELECT 'coordinates-outside-region' AS check_name, v.id AS village_id, 'village' AS record_type, v.id AS record_id,
             JSON_OBJECT('latitude', v.latitude, 'longitude', v.longitude) AS details
        FROM village v
       WHERE v.latitude IS NOT NULL AND v.longitude IS NOT NULL
         AND NOT (v.latitude BETWEEN ? AND ? AND v.longitude BETWEEN ? AND ?)
         AND (? IS NULL OR v.id = ?)`,
    params: (id) => [B.minLatitude, B.maxLatitude, B.minLongitude, B.maxLongitude, id, id],
  },
  // Consecutive figures of the same kind (same-year figures are conflicts, not jumps). The window runs on
  // the table alone; pairs where either figure was rejected by a reviewer are dropped afterwards.
  'population-jump': {
    sql: `
      SELECT 'population-jump' AS check_name, t.village_id, 'population-record' AS record_type, t.id AS record_id,
             JSON_OBJECT('typeOfFigure', NULLIF(t.kind, ''), 'previousYear', t.prev_year, 'previousPopulation', t.prev_pop,
                         'previousRecordId', t.prev_id, 'year', t.reference_year, 'population', t.population) AS details
        FROM (
          SELECT p.id, p.village_id, p.reference_year, p.population, COALESCE(p.type_of_figure, '') AS kind,
                 LAG(p.population) OVER w AS prev_pop, LAG(p.reference_year) OVER w AS prev_year, LAG(p.id) OVER w AS prev_id
            FROM population_records p
           WHERE (? IS NULL OR p.village_id = ?)
          WINDOW w AS (PARTITION BY p.village_id, COALESCE(p.type_of_figure, '') ORDER BY p.reference_year, p.id)
        ) t
       WHERE t.prev_pop IS NOT NULL AND t.prev_year <> t.reference_year AND t.prev_pop > 0 AND t.population > 0
         AND (t.population > t.prev_pop * ${POPULATION_JUMP_FACTOR} OR t.prev_pop > t.population * ${POPULATION_JUMP_FACTOR})
         AND NOT EXISTS (SELECT 1 FROM verification v
                          WHERE v.entity_type = 'population-record' AND v.entity_id IN (t.id, t.prev_id) AND v.status = 'rejected')`,
    params: (id) => [id, id],
  },
  'distance-shorter-than-straight-line': {
    sql: `
      SELECT 'distance-shorter-than-straight-line' AS check_name, d.village_id, 'village-relation' AS record_type, d.id AS record_id,
             JSON_OBJECT('relatedVillageId', d.related_village_id, 'distanceKm', d.distance_km, 'straightLineKm', ROUND(d.straight_km, 2)) AS details
        FROM (${STRAIGHT_LINE_SQL()}) d
       WHERE d.distance_km < d.straight_km - ${DISTANCE_TOLERANCE_KM}`,
    params: (id) => [id, id, id],
  },
  'distance-too-long': {
    sql: `
      SELECT 'distance-too-long' AS check_name, d.village_id, 'village-relation' AS record_type, d.id AS record_id,
             JSON_OBJECT('relatedVillageId', d.related_village_id, 'distanceKm', d.distance_km, 'straightLineKm', ROUND(d.straight_km, 2)) AS details
        FROM (${STRAIGHT_LINE_SQL()}) d
       WHERE d.distance_km > d.straight_km * ${DISTANCE_TOO_LONG_RATIO} + ${DISTANCE_TOLERANCE_KM}`,
    params: (id) => [id, id, id],
  },
  'self-relation': {
    sql: `
      SELECT 'self-relation' AS check_name, r.village_id, 'village-relation' AS record_type, r.id AS record_id,
             JSON_OBJECT('relatedVillageId', r.related_village_id) AS details
        FROM village_relations r
       WHERE r.village_id = r.related_village_id AND (? IS NULL OR r.village_id = ?)`,
    params: (id) => [id, id],
  },
};

/** Recorded distance next to the straight-line distance between the two villages' coordinates. */
function STRAIGHT_LINE_SQL(): string {
  return `
    SELECT r.id, r.village_id, r.related_village_id, r.distance_km,
           ST_Distance_Sphere(POINT(a.longitude, a.latitude), POINT(b.longitude, b.latitude)) / 1000 AS straight_km
      FROM village_relations r
      JOIN village a ON a.id = r.village_id
      JOIN village b ON b.id = r.related_village_id
      LEFT JOIN verification v ON v.entity_type = 'village-relation' AND v.entity_id = r.id
     WHERE r.distance_km IS NOT NULL AND r.village_id <> r.related_village_id
       AND a.latitude BETWEEN -90 AND 90 AND b.latitude BETWEEN -90 AND 90
       AND a.longitude BETWEEN -180 AND 180 AND b.longitude BETWEEN -180 AND 180
       AND COALESCE(v.status, 'pending') <> 'rejected'
       AND (? IS NULL OR r.village_id = ? OR r.related_village_id = ?)`;
}

/** Boolean SQL for each kind of gap; `0` is a value, only NULL (or no rows) is missing. */
const MISSING_SQL: Record<MissingField, string> = {
  coordinates: '(v.latitude IS NULL OR v.longitude IS NULL)',
  governorate: 'v.governorate_id IS NULL',
  elevation: 'v.elevation_meters IS NULL',
  landArea: 'v.land_area_dunums IS NULL',
  population: 'NOT EXISTS (SELECT 1 FROM population_records p WHERE p.village_id = v.id)',
  history: 'NOT EXISTS (SELECT 1 FROM historical_events h WHERE h.village_id = v.id)',
};

const MISSING_FIELD_LIST = Object.keys(MISSING_SQL) as MissingField[];

@Injectable()
export class DataQualityRepository {
  constructor(private readonly dataSource: DataSource) {}

  private query<T = Row>(sql: string, params: unknown[]): Promise<T[]> {
    return this.dataSource.query(sql, params) as Promise<T[]>;
  }

  /**
   * The page query carries the total (`COUNT(*) OVER ()`), so the report runs once. Only a page past the
   * end has no row to carry it; then the total is counted separately.
   */
  private async totalOf(rows: Row[], skip: number, countSql: string, params: unknown[]): Promise<number> {
    if (rows.length > 0) return Number(rows[0].total_count);
    if (skip === 0) return 0;
    const count = await this.query<{ total: number | string }>(countSql, params);
    return Number(count[0]?.total ?? 0);
  }

  // --- Conflicts ------------------------------------------------------------

  private conflictUnion(types: readonly ConflictType[], villageId: number | null, status: ConflictStatus) {
    // Cast outside each GROUP BY (only_full_group_by), so the UNION gets one collation.
    const sql = types
      .map((t) => `SELECT ${K('x.type')} AS type, x.village_id, ${K('x.k1')} AS k1, ${K('x.k2')} AS k2, x.is_open FROM (${CONFLICT_GROUPS[t]}) x`)
      .join('\nUNION ALL\n');
    const params = types.flatMap((t) => villageParams(t, villageId));
    const where = status === 'open' ? 'WHERE g.is_open' : '';
    return { sql: `SELECT * FROM (${sql}) g ${where}`, params };
  }

  async findConflictGroups(
    types: readonly ConflictType[],
    villageId: number | null,
    status: ConflictStatus,
    page: PageRequest,
  ): Promise<[ConflictGroupRow[], number]> {
    const { sql, params } = this.conflictUnion(types, villageId, status);
    const { skip, take } = toSkipTake(page);
    const rows = await this.query(
      `SELECT g.*, COUNT(*) OVER () AS total_count FROM (${sql}) g ORDER BY g.village_id, g.type, g.k1, g.k2 LIMIT ? OFFSET ?`,
      [...params, take, skip],
    );
    const total = await this.totalOf(rows, skip, `SELECT COUNT(*) AS total FROM (${sql}) c`, params);
    return [
      rows.map((r) => ({
        type: r.type as ConflictType,
        villageId: Number(r.village_id),
        k1: String(r.k1),
        k2: String(r.k2),
        open: Number(r.is_open) === 1,
      })),
      total,
    ];
  }

  async countOpenConflicts(type: ConflictType): Promise<number> {
    const { sql, params } = this.conflictUnion([type], null, 'open');
    const rows = await this.query<{ total: number | string }>(`SELECT COUNT(*) AS total FROM (${sql}) c`, params);
    return Number(rows[0]?.total ?? 0);
  }

  /** Every record of the given groups, with its source, review status and latest audit entry. */
  async findConflictMembers(groups: ConflictGroupRow[]): Promise<ConflictMemberRow[]> {
    const byType = (t: ConflictType) => groups.filter((g) => g.type === t);
    const results: Row[][] = [];

    const population = byType('population-record');
    if (population.length > 0) {
      results.push(
        await this.query(
          `SELECT 'population-record' AS type, p.village_id, CAST(p.reference_year AS CHAR) AS k1,
                  COALESCE(p.type_of_figure, '') AS k2, p.id AS record_id, p.population AS value, ${MEMBER_COLUMNS}
             FROM population_records p
             LEFT JOIN sources s ON s.id = p.source_id
             LEFT JOIN verification v ON v.entity_type = 'population-record' AND v.entity_id = p.id
             ${LAST_CHANGE('population-record', 'p')}
            WHERE (p.village_id, p.reference_year, COALESCE(p.type_of_figure, '')) IN (${population.map(() => '(?, ?, ?)').join(', ')})
            ORDER BY p.village_id, p.reference_year, p.id`,
          population.flatMap((g) => [g.villageId, Number(g.k1), g.k2]),
        ),
      );
    }

    const events = byType('historical-event');
    if (events.length > 0) {
      results.push(
        await this.query(
          `SELECT 'historical-event' AS type, h.village_id, h.title_ar AS k1, '' AS k2, h.id AS record_id,
                  DATE_FORMAT(h.event_date, '%Y-%m-%d') AS value, ${MEMBER_COLUMNS}
             FROM historical_events h
             LEFT JOIN sources s ON s.id = h.source_id
             LEFT JOIN verification v ON v.entity_type = 'historical-event' AND v.entity_id = h.id
             ${LAST_CHANGE('historical-event', 'h')}
            WHERE h.event_date IS NOT NULL AND (h.village_id, h.title_ar) IN (${events.map(() => '(?, ?)').join(', ')})
            ORDER BY h.village_id, h.event_date, h.id`,
          events.flatMap((g) => [g.villageId, g.k1]),
        ),
      );
    }

    const relations = byType('village-relation');
    if (relations.length > 0) {
      results.push(
        await this.query(
          `SELECT 'village-relation' AS type, LEAST(r.village_id, r.related_village_id) AS village_id,
                  CAST(LEAST(r.village_id, r.related_village_id) AS CHAR) AS k1,
                  CAST(GREATEST(r.village_id, r.related_village_id) AS CHAR) AS k2,
                  r.id AS record_id, r.distance_km AS value, ${MEMBER_COLUMNS}
             FROM village_relations r
             LEFT JOIN sources s ON s.id = r.source_id
             LEFT JOIN verification v ON v.entity_type = 'village-relation' AND v.entity_id = r.id
             ${LAST_CHANGE('village-relation', 'r')}
            WHERE r.distance_km IS NOT NULL
              AND (LEAST(r.village_id, r.related_village_id), GREATEST(r.village_id, r.related_village_id))
                  IN (${relations.map(() => '(?, ?)').join(', ')})
            ORDER BY village_id, r.distance_km, r.id`,
          relations.flatMap((g) => [Number(g.k1), Number(g.k2)]),
        ),
      );
    }

    return results.flat().map((r) => ({
      type: r.type as ConflictType,
      villageId: Number(r.village_id),
      k1: String(r.k1),
      k2: String(r.k2),
      recordId: Number(r.record_id),
      value: r.type === 'historical-event' ? String(r.value) : Number(r.value),
      sourceId: r.source_id === null ? null : Number(r.source_id),
      sourceTitle: (r.source_title as string | null) ?? null,
      verificationId: r.verification_id === null ? null : Number(r.verification_id),
      verificationStatus: (r.verification_status as string | null) ?? null,
      auditAction: (r.audit_action as string | null) ?? null,
      auditUserId: r.audit_user_id === null ? null : Number(r.audit_user_id),
      auditUserName: (r.audit_user_name as string | null) ?? null,
      auditAt: (r.audit_at as Date | string | null) ?? null,
    }));
  }

  // --- Plausibility checks --------------------------------------------------

  private issueUnion(checks: readonly CheckName[], villageId: number | null) {
    return {
      sql: checks.map((c) => CHECK_QUERIES[c].sql).join('\nUNION ALL\n'),
      params: checks.flatMap((c) => CHECK_QUERIES[c].params(villageId)),
    };
  }

  async findIssues(checks: readonly CheckName[], villageId: number | null, page: PageRequest): Promise<[IssueRow[], number]> {
    const { sql, params } = this.issueUnion(checks, villageId);
    const { skip, take } = toSkipTake(page);
    const rows = await this.query(
      `SELECT i.*, COUNT(*) OVER () AS total_count FROM (${sql}) i ORDER BY i.village_id, i.check_name, i.record_id LIMIT ? OFFSET ?`,
      [...params, take, skip],
    );
    const total = await this.totalOf(rows, skip, `SELECT COUNT(*) AS total FROM (${sql}) i`, params);
    return [
      rows.map((r) => ({
        check: r.check_name as CheckName,
        villageId: Number(r.village_id),
        recordType: r.record_type as IssueRow['recordType'],
        recordId: Number(r.record_id),
        details: typeof r.details === 'string' ? (JSON.parse(r.details) as Record<string, unknown>) : (r.details as Record<string, unknown>),
      })),
      total,
    ];
  }

  async countIssues(check: CheckName): Promise<number> {
    const { sql, params } = this.issueUnion([check], null);
    const rows = await this.query<{ total: number | string }>(`SELECT COUNT(*) AS total FROM (${sql}) i`, params);
    return Number(rows[0]?.total ?? 0);
  }

  // --- Missing data ---------------------------------------------------------

  async findIncomplete(missing: readonly MissingField[], governorateId: number | null, page: PageRequest): Promise<[IncompleteRow[], number]> {
    const flags = MISSING_FIELD_LIST.map((f) => `${MISSING_SQL[f]} AS m_${f}`).join(',\n           ');
    // Listed fields: all of them missing. None listed: at least one field missing.
    const condition =
      missing.length > 0 ? missing.map((f) => MISSING_SQL[f]).join(' AND ') : `(${MISSING_FIELD_LIST.map((f) => MISSING_SQL[f]).join(' OR ')})`;
    const where = `WHERE ${condition} AND (? IS NULL OR v.governorate_id = ?)`;
    const { skip, take } = toSkipTake(page);

    const [rows, count] = await Promise.all([
      this.query(
        `SELECT v.id, v.current_name, v.governorate_id,
                ${flags}
           FROM village v
          ${where}
          ORDER BY v.id
          LIMIT ? OFFSET ?`,
        [governorateId, governorateId, take, skip],
      ),
      this.query<{ total: number | string }>(`SELECT COUNT(*) AS total FROM village v ${where}`, [governorateId, governorateId]),
    ]);

    return [
      rows.map((r) => ({
        villageId: Number(r.id),
        name: (r.current_name as string | null) ?? null,
        governorateId: r.governorate_id === null ? null : Number(r.governorate_id),
        missing: MISSING_FIELD_LIST.filter((f) => Number(r[`m_${f}`]) === 1),
      })),
      Number(count[0]?.total ?? 0),
    ];
  }

  /** Villages missing each field, plus the total and how many have nothing missing. */
  async countMissing(): Promise<{ total: number; complete: number; missing: Record<MissingField, number> }> {
    const sums = MISSING_FIELD_LIST.map((f) => `SUM(${MISSING_SQL[f]}) AS m_${f}`).join(', ');
    const anyMissing = MISSING_FIELD_LIST.map((f) => MISSING_SQL[f]).join(' OR ');
    const [row] = await this.query(`SELECT COUNT(*) AS total, SUM(NOT (${anyMissing})) AS complete, ${sums} FROM village v`, []);
    return {
      total: Number(row?.total ?? 0),
      complete: Number(row?.complete ?? 0),
      missing: Object.fromEntries(MISSING_FIELD_LIST.map((f) => [f, Number(row?.[`m_${f}`] ?? 0)])) as Record<MissingField, number>,
    };
  }

  async villageNames(ids: number[]): Promise<Map<number, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.query<{ id: number | string; current_name: string }>(
      `SELECT id, current_name FROM village WHERE id IN (${ids.map(() => '?').join(', ')})`,
      ids,
    );
    return new Map(rows.map((r) => [Number(r.id), r.current_name]));
  }
}
