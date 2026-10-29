import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../common';
import { Village } from '../../villages/village.entity';
import type { PopulationSortField } from './dto/list-population-records-query.dto';
import { PopulationRecord } from './entities/population-record.entity';
import { conflictKey } from './population-rules';

const SORT_COLUMNS: Record<PopulationSortField, string> = {
  referenceYear: 'p.reference_year',
  population: 'p.population',
  createdAt: 'p.created_at',
};

export interface PopulationFilter {
  yearFrom?: number;
  yearTo?: number;
  sourceId?: number;
  typeOfFigure?: string;
}

/**
 * Data access for `population_records`. Every write accepts an optional
 * EntityManager so the service can run it inside a transaction.
 */
@Injectable()
export class PopulationRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(PopulationRecord);
  }

  findById(
    id: number,
    manager?: EntityManager,
  ): Promise<PopulationRecord | null> {
    return this.repo(manager).findOneBy({ id });
  }

  /**
   * Only existence is needed. The village module owns the `village` table; until it
   * exposes `assertExists` (like `SourcesService`), this single read goes through its entity.
   */
  villageExists(villageId: number, manager?: EntityManager): Promise<boolean> {
    return (manager ?? this.dataSource.manager)
      .getRepository(Village)
      .existsBy({ id: villageId });
  }

  findPage(
    villageId: number,
    filter: PopulationFilter,
    page: PageRequest,
    sort: SortField<PopulationSortField>[],
  ): Promise<[PopulationRecord[], number]> {
    const qb = this.repo()
      .createQueryBuilder('p')
      .where('p.village_id = :villageId', { villageId });

    if (filter.yearFrom !== undefined)
      qb.andWhere('p.reference_year >= :yearFrom', {
        yearFrom: filter.yearFrom,
      });
    if (filter.yearTo !== undefined)
      qb.andWhere('p.reference_year <= :yearTo', { yearTo: filter.yearTo });
    if (filter.sourceId !== undefined)
      qb.andWhere('p.source_id = :sourceId', { sourceId: filter.sourceId });
    if (filter.typeOfFigure !== undefined)
      qb.andWhere('p.type_of_figure = :type', { type: filter.typeOfFigure });

    sort.forEach((s, i) =>
      i === 0
        ? qb.orderBy(SORT_COLUMNS[s.field], s.direction)
        : qb.addOrderBy(SORT_COLUMNS[s.field], s.direction),
    );
    // A unique tie-breaker keeps pages stable when sort values repeat.
    qb.addOrderBy('p.id', 'ASC');

    const { skip, take } = toSkipTake(page);
    return qb.skip(skip).take(take).getManyAndCount();
  }

  /**
   * Another record with the same village, year, source and kind of figure.
   * `<=>` is MySQL's NULL-safe equality, so "no type" matches "no type".
   */
  findDuplicate(
    fields: Pick<
      PopulationRecord,
      'village_id' | 'reference_year' | 'source_id' | 'type_of_figure'
    >,
    excludeId?: number,
    manager?: EntityManager,
  ): Promise<PopulationRecord | null> {
    const qb = this.repo(manager)
      .createQueryBuilder('p')
      .where('p.village_id = :villageId', { villageId: fields.village_id })
      .andWhere('p.reference_year = :year', { year: fields.reference_year })
      .andWhere('p.source_id <=> :sourceId', { sourceId: fields.source_id })
      .andWhere('p.type_of_figure <=> :type', { type: fields.type_of_figure });
    if (excludeId !== undefined)
      qb.andWhere('p.id <> :excludeId', { excludeId });
    return qb.getOne();
  }

  /**
   * Year + kind of figure combinations of one village where sources disagree.
   * Raw SQL (ADR-0003): GROUP BY ... HAVING COUNT(DISTINCT ...) states the
   * rule directly and runs in one query over the village's rows.
   * Returns keys built by `conflictKey`.
   */
  async findConflictKeys(villageId: number): Promise<Set<string>> {
    const rows: { year: number | string; figure_type: string }[] =
      await this.dataSource.manager.query(
        `SELECT reference_year AS year, COALESCE(type_of_figure, '') AS figure_type
         FROM population_records
        WHERE village_id = ?
        GROUP BY reference_year, COALESCE(type_of_figure, '')
       HAVING COUNT(DISTINCT population) > 1`,
        [villageId],
      );
    return new Set(
      rows.map((r) =>
        conflictKey(
          Number(r.year),
          r.figure_type === '' ? null : r.figure_type,
        ),
      ),
    );
  }

  create(fields: Partial<PopulationRecord>): PopulationRecord {
    return this.repo().create(fields);
  }

  save(
    record: PopulationRecord,
    manager?: EntityManager,
  ): Promise<PopulationRecord> {
    return this.repo(manager).save(record);
  }

  async delete(id: number, manager?: EntityManager): Promise<void> {
    await this.repo(manager).delete({ id });
  }
}
