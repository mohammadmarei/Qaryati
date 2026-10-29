import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../../common';
import { HistoricalEvent } from '../entities/historical-event.entity';
import { escapeLike } from '../heritage-rules';
import type { HistoricalEventSortField } from './dto/list-historical-events-query.dto';

const SORT_COLUMNS: Record<HistoricalEventSortField, string> = {
  eventDate: 'he.event_date',
  titleAr: 'he.title_ar',
  createdAt: 'he.created_at',
};

export interface HistoricalEventFilter {
  q?: string;
  fromYear?: number;
  toYear?: number;
  sourceId?: number;
}

/**
 * Data access for `historical_events`. Every write accepts an optional
 * EntityManager so the service can run it inside a transaction.
 */
@Injectable()
export class HistoricalEventsRepository {
  constructor(private readonly dataSource: DataSource) {}

  private repo(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(HistoricalEvent);
  }

  findById(id: number, manager?: EntityManager): Promise<HistoricalEvent | null> {
    return this.repo(manager).findOneBy({ id });
  }

  findPage(
    villageId: number,
    filter: HistoricalEventFilter,
    page: PageRequest,
    sort: SortField<HistoricalEventSortField>[],
  ): Promise<[HistoricalEvent[], number]> {
    const qb = this.repo()
      .createQueryBuilder('he')
      .where('he.village_id = :villageId', { villageId });

    if (filter.q !== undefined && filter.q.trim() !== '') {
      qb.andWhere('(he.title_ar LIKE :q OR he.title_eng LIKE :q)', {
        q: `%${escapeLike(filter.q.trim())}%`,
      });
    }
    // Compared as dates, not with YEAR(), so an index on event_date could be used if one is added.
    if (filter.fromYear !== undefined)
      qb.andWhere('he.event_date >= :from', { from: `${filter.fromYear}-01-01` });
    if (filter.toYear !== undefined)
      qb.andWhere('he.event_date <= :to', { to: `${filter.toYear}-12-31` });
    if (filter.sourceId !== undefined)
      qb.andWhere('he.source_id = :sourceId', { sourceId: filter.sourceId });

    sort.forEach((s, i) => {
      // Undated events go last in either direction, so a timeline never starts with "date unknown".
      if (s.field === 'eventDate') {
        if (i === 0) qb.orderBy('he.event_date IS NULL', 'ASC');
        else qb.addOrderBy('he.event_date IS NULL', 'ASC');
        qb.addOrderBy(SORT_COLUMNS.eventDate, s.direction);
        return;
      }
      if (i === 0) qb.orderBy(SORT_COLUMNS[s.field], s.direction);
      else qb.addOrderBy(SORT_COLUMNS[s.field], s.direction);
    });
    // A unique tie-breaker keeps pages stable when sort values repeat.
    qb.addOrderBy('he.id', 'ASC');

    const { skip, take } = toSkipTake(page);
    return qb.offset(skip).limit(take).getManyAndCount();
  }

  /**
   * Another record with the same village, Arabic title, date and source.
   * `<=>` is MySQL's NULL-safe equality, so "no date" matches "no date". Titles compare with the
   * column's case- and accent-insensitive collation.
   */
  findDuplicate(
    fields: Pick<HistoricalEvent, 'village_id' | 'title_ar' | 'event_date' | 'source_id'>,
    excludeId?: number,
    manager?: EntityManager,
  ): Promise<HistoricalEvent | null> {
    const qb = this.repo(manager)
      .createQueryBuilder('he')
      .where('he.village_id = :villageId', { villageId: fields.village_id })
      .andWhere('he.title_ar = :titleAr', { titleAr: fields.title_ar })
      .andWhere('he.event_date <=> :eventDate', { eventDate: fields.event_date })
      .andWhere('he.source_id <=> :sourceId', { sourceId: fields.source_id });
    if (excludeId !== undefined) qb.andWhere('he.id <> :excludeId', { excludeId });
    return qb.getOne();
  }

  /**
   * Ids of the village's events whose sources disagree on the date: same title, more than one
   * distinct date (ADR-0008 conflict key). Raw SQL (ADR-0003): GROUP BY ... HAVING COUNT(DISTINCT ...)
   * states the rule directly and runs in one query over the village's rows.
   */
  async findConflictingIds(villageId: number): Promise<Set<number>> {
    const rows: { id: number | string }[] = await this.dataSource.manager.query(
      `SELECT he.id
         FROM historical_events he
         JOIN (SELECT title_ar
                 FROM historical_events
                WHERE village_id = ? AND event_date IS NOT NULL
                GROUP BY title_ar
               HAVING COUNT(DISTINCT event_date) > 1) c
           ON he.title_ar = c.title_ar
        WHERE he.village_id = ? AND he.event_date IS NOT NULL`,
      [villageId, villageId],
    );
    return new Set(rows.map((r) => Number(r.id)));
  }

  create(fields: Partial<HistoricalEvent>): HistoricalEvent {
    return this.repo().create(fields);
  }

  save(event: HistoricalEvent, manager?: EntityManager): Promise<HistoricalEvent> {
    return this.repo(manager).save(event);
  }

  async delete(id: number, manager?: EntityManager): Promise<void> {
    await this.repo(manager).delete({ id });
  }
}
