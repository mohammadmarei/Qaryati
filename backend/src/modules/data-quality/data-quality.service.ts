import { Injectable } from '@nestjs/common';
import { toPaginated, TtlCache, type Paginated } from '../../common';
import {
  CHECKS,
  CONFLICT_TYPES,
  DISTANCE_TOO_LONG_RATIO,
  MISSING_FIELDS,
  POPULATION_JUMP_FACTOR,
  type CheckName,
  type ConflictType,
} from './data-quality-rules';
import { DataQualityRepository, type ConflictGroupRow, type ConflictMemberRow, type IssueRow } from './data-quality.repository';
import type { ConflictGroup, DataIssue, DataQualitySummary, IncompleteVillage, LastChange } from './dto/data-quality.response';
import type { ListConflictsQueryDto, ListIncompleteQueryDto, ListIssuesQueryDto } from './dto/data-quality-queries.dto';

const FIELD: Record<ConflictType, ConflictGroup['field']> = {
  'population-record': 'population',
  'historical-event': 'eventDate',
  'village-relation': 'distanceKm',
};

/**
 * The summary scans every village and record (about 1.3 s on 20,000 villages and 160,000 population
 * figures), and it is a dashboard number, so it is kept for a minute. The lists are not cached: a
 * reviewer who just resolved a conflict expects it to disappear.
 */
export const SUMMARY_CACHE_TTL_MS = 60_000;

const groupId = (g: { type: string; villageId: number; k1: string; k2: string }) => [g.type, g.villageId, g.k1, g.k2].join('|');

/**
 * Data-quality reports for reviewers and editors (ADR-0008):
 * - **conflicts:** the same fact with different values from different records, across all villages,
 *   each value with its source, review status and its latest audit-log entry (who entered it, when);
 * - **issues:** plausibility checks that flag suspicious but allowed values;
 * - **incomplete:** villages with undocumented fields, so gaps can be filled on purpose.
 *
 * Read-only: a reviewer resolves a conflict through the review workflow (verify one value, reject the
 * others with a reason), which is recorded in the audit log; an editor fills a gap through the owning
 * module's API.
 */
@Injectable()
export class DataQualityService {
  private readonly summaryCache = new TtlCache<DataQualitySummary>(SUMMARY_CACHE_TTL_MS, 1);

  constructor(private readonly reports: DataQualityRepository) {}

  async conflicts(query: ListConflictsQueryDto): Promise<Paginated<ConflictGroup>> {
    const types = query.type ? [query.type] : CONFLICT_TYPES;
    const [groups, total] = await this.reports.findConflictGroups(types, query.villageId ?? null, query.status ?? 'open', query);
    const [members, names] = await Promise.all([
      this.reports.findConflictMembers(groups),
      this.reports.villageNames([...new Set(groups.map((g) => g.villageId))]),
    ]);

    const byGroup = new Map<string, ConflictMemberRow[]>();
    for (const m of members) byGroup.set(groupId(m), [...(byGroup.get(groupId(m)) ?? []), m]);

    return toPaginated(
      groups.map((g) => toConflictGroup(g, byGroup.get(groupId(g)) ?? [], names.get(g.villageId) ?? null)),
      total,
      query,
    );
  }

  async issues(query: ListIssuesQueryDto): Promise<Paginated<DataIssue>> {
    const checks = query.check ? [query.check] : CHECKS;
    const [rows, total] = await this.reports.findIssues(checks, query.villageId ?? null, query);
    const names = await this.reports.villageNames([...new Set(rows.map((r) => r.villageId))]);
    return toPaginated(
      rows.map((r) => toIssue(r, names.get(r.villageId) ?? null)),
      total,
      query,
    );
  }

  async incomplete(query: ListIncompleteQueryDto): Promise<Paginated<IncompleteVillage>> {
    const [rows, total] = await this.reports.findIncomplete(query.missing ?? [], query.governorateId ?? null, query);
    return toPaginated(
      rows.map((r) => ({ village: { id: r.villageId, name: r.name, governorateId: r.governorateId }, missing: r.missing })),
      total,
      query,
    );
  }

  async summary(): Promise<DataQualitySummary> {
    return (await this.summaryCache.getOrLoad('summary', () => this.computeSummary())).value;
  }

  private async computeSummary(): Promise<DataQualitySummary> {
    const [conflictCounts, issueCounts, missing] = await Promise.all([
      Promise.all(CONFLICT_TYPES.map((t) => this.reports.countOpenConflicts(t))),
      Promise.all(CHECKS.map((c) => this.reports.countIssues(c))),
      this.reports.countMissing(),
    ]);
    return {
      villages: { total: missing.total, complete: missing.complete },
      openConflicts: Object.fromEntries(CONFLICT_TYPES.map((t, i) => [t, conflictCounts[i]])) as DataQualitySummary['openConflicts'],
      issues: Object.fromEntries(CHECKS.map((c, i) => [c, issueCounts[i]])) as DataQualitySummary['issues'],
      missing: Object.fromEntries(MISSING_FIELDS.map((f) => [f, missing.missing[f]])) as DataQualitySummary['missing'],
    };
  }
}

function toConflictGroup(g: ConflictGroupRow, members: ConflictMemberRow[], villageName: string | null): ConflictGroup {
  const key: ConflictGroup['key'] =
    g.type === 'population-record'
      ? { referenceYear: Number(g.k1), typeOfFigure: g.k2 === '' ? null : g.k2 }
      : g.type === 'historical-event'
        ? { title: g.k1 }
        : { villageId: Number(g.k1), relatedVillageId: Number(g.k2) };

  return {
    type: g.type,
    village: { id: g.villageId, name: villageName },
    key,
    field: FIELD[g.type],
    open: g.open,
    values: members.map((m) => ({
      recordId: m.recordId,
      value: m.value,
      source: m.sourceId === null ? null : { id: m.sourceId, title: m.sourceTitle ?? '' },
      verification: m.verificationId === null ? null : { id: m.verificationId, status: m.verificationStatus ?? 'pending' },
      lastChange: toLastChange(m),
    })),
  };
}

function toLastChange(m: ConflictMemberRow): LastChange | null {
  if (m.auditAction === null || m.auditAt === null) return null;
  return { action: m.auditAction, userId: m.auditUserId, userName: m.auditUserName, at: new Date(m.auditAt).toISOString() };
}

const MESSAGES: Record<CheckName, (d: Record<string, unknown>) => string> = {
  'coordinates-outside-region': (d) => `Coordinates (${String(d.latitude)}, ${String(d.longitude)}) are outside historic Palestine`,
  'population-jump': (d) =>
    `Population changes from ${String(d.previousPopulation)} (${String(d.previousYear)}) to ${String(d.population)} (${String(d.year)}): ` +
    `more than ${POPULATION_JUMP_FACTOR} times`,
  'distance-shorter-than-straight-line': (d) =>
    `Recorded distance ${String(d.distanceKm)} km is shorter than the straight line between the villages (${String(d.straightLineKm)} km)`,
  'distance-too-long': (d) =>
    `Recorded distance ${String(d.distanceKm)} km is more than ${DISTANCE_TOO_LONG_RATIO} times the straight line (${String(d.straightLineKm)} km)`,
  'self-relation': () => 'A village is listed as near itself',
};

function toIssue(r: IssueRow, villageName: string | null): DataIssue {
  return {
    check: r.check,
    village: { id: r.villageId, name: villageName },
    recordType: r.recordType,
    recordId: r.recordId,
    message: MESSAGES[r.check](r.details),
    details: r.details,
  };
}
