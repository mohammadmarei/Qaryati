import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../../common';
import { Source } from '../entities/source.entity';
import type { SourceSortField } from './dto/list-sources-query.dto';

const SORT_COLUMNS: Record<SourceSortField, string> = {
  title: 's.title',
  publicationDate: 's.publication_date',
  createdAt: 's.created_at',
};

/**
 * Tables whose rows cite a source through `source_id`, with the resource name
 * used in the API. Their foreign keys are `ON DELETE SET NULL`, so deleting a
 * cited source would silently erase provenance; the service checks this list first.
 */
export const SOURCE_REFERENCES = [
  { table: 'village_name', resource: 'village-name' },
  { table: 'village_relations', resource: 'village-relation' },
  { table: 'population_records', resource: 'population-record' },
  { table: 'historical_events', resource: 'historical-event' },
  { table: 'landmarks', resource: 'landmark' },
  { table: 'cultural_practices', resource: 'cultural-practice' },
  { table: 'village_agricultural_products', resource: 'agricultural-product' },
  { table: 'economic_activities', resource: 'economic-activity' },
  { table: 'facilities', resource: 'facility' },
] as const;

export interface SourceFilter {
  q?: string;
  type?: string;
}

/** `%` and `_` typed by a user must match literally in LIKE. */
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Data access for the `sources` table. Every write accepts an optional
 * EntityManager so the service can run it inside a transaction.
 */
@Injectable()
export class SourcesRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(Source);
  }

  findById(id: number, manager?: EntityManager): Promise<Source | null> {
    return this.repo(manager).findOneBy({ id });
  }

  findPage(filter: SourceFilter, page: PageRequest, sort: SortField<SourceSortField>[]): Promise<[Source[], number]> {
    const qb = this.repo().createQueryBuilder('s');

    if (filter.q) {
      qb.andWhere('(s.title LIKE :q OR s.author LIKE :q OR s.organization LIKE :q OR s.reference LIKE :q)', {
        q: `%${escapeLike(filter.q)}%`,
      });
    }
    if (filter.type) qb.andWhere('s.source_type = :type', { type: filter.type });

    sort.forEach((s, i) => (i === 0 ? qb.orderBy(SORT_COLUMNS[s.field], s.direction) : qb.addOrderBy(SORT_COLUMNS[s.field], s.direction)));
    // A unique tie-breaker keeps pages stable when sort values repeat.
    qb.addOrderBy('s.id', 'ASC');

    const { skip, take } = toSkipTake(page);
    return qb.skip(skip).take(take).getManyAndCount();
  }

  /**
   * Another source with the same title, publication date and author/organization.
   * Comparison follows the column collation (case-insensitive).
   */
  findDuplicate(
    fields: Pick<Source, 'title' | 'publication_date' | 'author' | 'organization'>,
    excludeId?: number,
  ): Promise<Source | null> {
    const qb = this.repo()
      .createQueryBuilder('s')
      .where('s.title = :title', { title: fields.title })
      .andWhere('s.publication_date <=> :date', { date: fields.publication_date })
      .andWhere('s.author <=> :author', { author: fields.author })
      .andWhere('s.organization <=> :organization', { organization: fields.organization });
    if (excludeId !== undefined) qb.andWhere('s.id <> :excludeId', { excludeId });
    return qb.getOne();
  }

  /**
   * Counts the records that cite a source, per table, in one round trip.
   * Raw SQL (ADR-0003): a UNION over tables owned by other modules is clearer
   * and cheaper than eight ORM queries. Table names come from the constant
   * list above; the id is always a bound parameter.
   */
  async countReferences(sourceId: number, manager?: EntityManager): Promise<Record<string, number>> {
    const sql = SOURCE_REFERENCES.map(({ table }) => `SELECT '${table}' AS ref, COUNT(*) AS n FROM \`${table}\` WHERE source_id = ?`).join(
      ' UNION ALL ',
    );
    const rows: { ref: string; n: string | number }[] = await (manager ?? this.dataSource.manager).query(
      sql,
      SOURCE_REFERENCES.map(() => sourceId),
    );

    const byTable = new Map(rows.map((r) => [r.ref, Number(r.n)]));
    return Object.fromEntries(SOURCE_REFERENCES.map(({ table, resource }) => [resource, byTable.get(table) ?? 0]));
  }

  create(fields: Partial<Source>): Source {
    return this.repo().create(fields);
  }

  save(source: Source, manager?: EntityManager): Promise<Source> {
    return this.repo(manager).save(source);
  }

  async delete(id: number, manager?: EntityManager): Promise<void> {
    await this.repo(manager).delete({ id });
  }
}
