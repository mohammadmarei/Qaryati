import { Injectable } from '@nestjs/common';
import { DataSource, In, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../common';
import { Village } from '../../villages/village.entity';
import { VillageRelation } from '../../village-relations/village-relation.entity';
import type { DistanceRow } from './geography-rules';

export const RELATION_SORT_FIELDS = ['distanceKm', 'id'] as const;
export type RelationSortField = (typeof RELATION_SORT_FIELDS)[number];

const SORT_COLUMNS: Record<RelationSortField, string> = { distanceKm: 'r.distance_km', id: 'r.id' };

/** The village columns a relation needs: a name to show and coordinates for the straight-line check. */
export type VillageBrief = Pick<Village, 'id' | 'current_name' | 'english_name' | 'latitude' | 'longitude'>;

/**
 * Data access for `village_relations`. Every write accepts an optional EntityManager so the service can run it
 * inside a transaction. The `village` table belongs to the village module; here it is only read, for existence,
 * names and coordinates.
 */
@Injectable()
export class GeographyRepository {
  constructor(private readonly dataSource: DataSource) {}

  private relations(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(VillageRelation);
  }

  findById(id: number): Promise<VillageRelation | null> {
    return this.relations().findOneBy({ id });
  }

  villageExists(id: number): Promise<boolean> {
    return this.dataSource.manager.getRepository(Village).existsBy({ id });
  }

  /** Relations that touch a village from either side. */
  findPage(
    villageId: number,
    page: PageRequest,
    sort: SortField<RelationSortField>[],
  ): Promise<[VillageRelation[], number]> {
    const qb = this.relations()
      .createQueryBuilder('r')
      .where('(r.village_id = :villageId OR r.related_village_id = :villageId)', { villageId });
    sort.forEach((s, i) =>
      i === 0 ? qb.orderBy(SORT_COLUMNS[s.field], s.direction) : qb.addOrderBy(SORT_COLUMNS[s.field], s.direction),
    );
    qb.addOrderBy('r.id', 'ASC');
    const { skip, take } = toSkipTake(page);
    return qb.skip(skip).take(take).getManyAndCount();
  }

  /** Every relation of a village, in both directions: what conflict detection compares. */
  findDistances(villageId: number): Promise<DistanceRow[]> {
    return this.relations()
      .createQueryBuilder('r')
      .select(['r.id', 'r.village_id', 'r.related_village_id', 'r.distance_km'])
      .where('(r.village_id = :villageId OR r.related_village_id = :villageId)', { villageId })
      .getMany();
  }

  async villagesById(ids: number[]): Promise<Map<number, VillageBrief>> {
    if (ids.length === 0) return new Map();
    const rows = await this.dataSource.manager.getRepository(Village).find({
      select: { id: true, current_name: true, english_name: true, latitude: true, longitude: true },
      where: { id: In(ids) },
    });
    return new Map(rows.map((v) => [v.id, v]));
  }

  /**
   * Another link with the same two villages (in either direction), the same source and the same distance.
   * `<=>` is MySQL's NULL-safe equality, so "no source" matches "no source".
   */
  findDuplicate(
    fields: Pick<VillageRelation, 'village_id' | 'related_village_id' | 'source_id' | 'distance_km'>,
    excludeId?: number,
  ): Promise<VillageRelation | null> {
    const qb = this.relations()
      .createQueryBuilder('r')
      .where(
        '((r.village_id = :a AND r.related_village_id = :b) OR (r.village_id = :b AND r.related_village_id = :a))',
        { a: fields.village_id, b: fields.related_village_id },
      )
      .andWhere('r.source_id <=> :sourceId', { sourceId: fields.source_id })
      .andWhere('r.distance_km <=> :distance', { distance: fields.distance_km });
    if (excludeId !== undefined) qb.andWhere('r.id <> :excludeId', { excludeId });
    return qb.getOne();
  }

  create(fields: Partial<VillageRelation>): VillageRelation {
    return this.relations().create(fields);
  }

  save(relation: VillageRelation, manager?: EntityManager): Promise<VillageRelation> {
    return this.relations(manager).save(relation);
  }

  async delete(id: number, manager?: EntityManager): Promise<void> {
    await this.relations(manager).delete({ id });
  }
}
