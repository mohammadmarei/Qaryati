import { Injectable } from '@nestjs/common';
import { DataSource, In, type EntityManager } from 'typeorm';
import { Village } from './entities/village.entity';
import { VillageName } from '../../village-names/village-name.entity';
import { Governorate } from '../../governorates/governorate.entity';
import { QueryVillagesDto } from './dto/query-villages.dto';
import { toFulltextQuery } from './search/search-normalization';

export interface VillagePage {
  page: number;
  limit: number;
}

const SORT_COLUMNS: Record<string, string> = {
  id: 'village.id',
  current_name: 'village.current_name',
  english_name: 'village.english_name',
  administrative_area: 'village.administrative_area',
  created_at: 'village.created_at',
};

/** Database access for villages and their associated names/governorates. */
@Injectable()
export class VillageRepository {
  constructor(private readonly dataSource: DataSource) {}

  private villages() {
    return this.dataSource.manager.getRepository(Village);
  }

  private villageNames() {
    return this.dataSource.manager.getRepository(VillageName);
  }

  private governorates() {
    return this.dataSource.manager.getRepository(Governorate);
  }

  async findPage(query: QueryVillagesDto, page: VillagePage): Promise<[Village[], number]> {
    // FULLTEXT ngram search over the normalised names (ADR-0003): it uses ft_village_search instead of
    // scanning every village and its names with LIKE '%…%'. The service has already checked the term.
    const fulltext = query.search?.trim() ? toFulltextQuery(query.search) : null;
    if (fulltext) return this.searchPage(fulltext, query, page);

    const qb = this.villages().createQueryBuilder('village');

    if (query.governorateId !== undefined && query.governorateId !== '') {
      const governorateId = Number(query.governorateId);
      qb.andWhere('village.governorate_id = :governorateId', { governorateId });
    }

    if (query.administrativeArea?.trim()) {
      qb.andWhere('village.administrative_area LIKE :area', {
        area: `%${escapeLike(query.administrativeArea.trim())}%`,
      });
    }

    const order = query.order?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    const sortColumn = SORT_COLUMNS[query.sortBy ?? 'current_name'] ?? SORT_COLUMNS.current_name;
    // Keep a deterministic secondary order when multiple rows share the same value.
    qb.orderBy(sortColumn, order).addOrderBy('village.id', 'ASC');
    qb.skip((page.page - 1) * page.limit).take(page.limit);

    return qb.getManyAndCount();
  }

  /**
   * Search page and total in one pass over the FULLTEXT index (ADR-0003: "ranking, pagination in one
   * query"). `COUNT(*) OVER ()` gives the total of the same match set the page is cut from, so MySQL runs
   * the phrase search once instead of once for the page and again for a separate COUNT; with a common
   * word that matches every village this halves the database time (feature/performance report).
   * Only ids leave the ranking step; the full rows of the page are then read by primary key.
   *
   * Raw SQL with bound parameters only: the sort column comes from the SORT_COLUMNS whitelist.
   */
  private async searchPage(
    fulltext: string,
    query: QueryVillagesDto,
    page: VillagePage,
  ): Promise<[Village[], number]> {
    const where = ['MATCH(v.search_text) AGAINST (? IN BOOLEAN MODE)'];
    const params: unknown[] = [fulltext, fulltext];

    if (query.governorateId !== undefined && query.governorateId !== '') {
      where.push('v.governorate_id = ?');
      params.push(Number(query.governorateId));
    }
    if (query.administrativeArea?.trim()) {
      where.push('v.administrative_area LIKE ?');
      params.push(`%${escapeLike(query.administrativeArea.trim())}%`);
    }

    // Without an explicit sort the best matches come first.
    const order = query.order?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    const sortColumn =
      query.sortBy === undefined
        ? null
        : (SORT_COLUMNS[query.sortBy] ?? SORT_COLUMNS.current_name).replace('village.', 'v.');
    const orderBy = sortColumn ? `m.sort_value ${order}, m.id ASC` : 'm.score DESC, m.id ASC';

    const rows: { id: number | string; total: number | string }[] = await this.dataSource.manager.query(
      `SELECT m.id, m.total
         FROM (SELECT v.id,
                      MATCH(v.search_text) AGAINST (? IN BOOLEAN MODE) AS score,
                      ${sortColumn ?? 'NULL'} AS sort_value,
                      COUNT(*) OVER () AS total
                 FROM village v
                WHERE ${where.join(' AND ')}) m
        ORDER BY ${orderBy}
        LIMIT ? OFFSET ?`,
      [...params, page.limit, (page.page - 1) * page.limit],
    );

    if (rows.length === 0) {
      // Past the last page there is no row to carry the total; count separately only in that case.
      const [{ total }]: { total: number | string }[] = await this.dataSource.manager.query(
        `SELECT COUNT(*) AS total FROM village v WHERE ${where.join(' AND ')}`,
        params.slice(1),
      );
      return [[], Number(total)];
    }

    const ids = rows.map((r) => Number(r.id));
    const villages = await this.villages().findBy({ id: In(ids) });
    const byId = new Map(villages.map((v) => [v.id, v]));
    return [ids.map((id) => byId.get(id)).filter((v): v is Village => v !== undefined), Number(rows[0].total)];
  }

  findById(id: number): Promise<Village | null> {
    return this.villages().findOneBy({ id });
  }

  async findGovernorate(id: number): Promise<Governorate | null> {
    const village = await this.findById(id);
    if (!village?.governorate_id) return null;
    return this.governorates().findOneBy({ id: village.governorate_id });
  }

  findNames(villageId: number): Promise<VillageName[]> {
    return this.villageNames().find({
      where: { village_id: villageId },
      order: { is_preferred: 'DESC', id: 'ASC' },
    });
  }

  exists(id: number): Promise<boolean> {
    return this.villages().existsBy({ id });
  }

  governorateExists(id: number): Promise<boolean> {
    return this.governorates().existsBy({ id });
  }

  /**
   * Another village with the same name in the same governorate. `<=>` is MySQL's NULL-safe equality, so
   * "no governorate" matches "no governorate". The same name in another governorate is a different village.
   */
  findDuplicate(
    fields: Pick<Village, 'current_name' | 'governorate_id'>,
    excludeId?: number,
  ): Promise<Village | null> {
    const qb = this.villages()
      .createQueryBuilder('village')
      .where('village.current_name = :name', { name: fields.current_name })
      .andWhere('village.governorate_id <=> :governorateId', { governorateId: fields.governorate_id });
    if (excludeId !== undefined) qb.andWhere('village.id <> :excludeId', { excludeId });
    return qb.getOne();
  }

  create(fields: Partial<Village>): Village {
    return this.villages().create(fields);
  }

  save(village: Village, manager?: EntityManager): Promise<Village> {
    return (manager ?? this.dataSource.manager).getRepository(Village).save(village);
  }

  async delete(id: number, manager?: EntityManager): Promise<void> {
    await (manager ?? this.dataSource.manager).getRepository(Village).delete({ id });
  }

  /**
   * How many records of each kind hang on a village. Deleting a village would cascade to all of them, and
   * their review entries would stay behind, so the service refuses while any exist. Names are not counted:
   * they belong to the village and go with it. One raw query, bound parameter only (ADR-0003).
   */
  async countContent(villageId: number, manager?: EntityManager): Promise<Record<string, number>> {
    const rows: { kind: string; n: number | string }[] = await (manager ?? this.dataSource.manager).query(
      `SELECT 'population' AS kind, COUNT(*) AS n FROM population_records WHERE village_id = ?
       UNION ALL SELECT 'historicalEvents', COUNT(*) FROM historical_events WHERE village_id = ?
       UNION ALL SELECT 'landmarks', COUNT(*) FROM landmarks WHERE village_id = ?
       UNION ALL SELECT 'culturalPractices', COUNT(*) FROM cultural_practices WHERE village_id = ?
       UNION ALL SELECT 'facilities', COUNT(*) FROM facilities WHERE village_id = ?
       UNION ALL SELECT 'economicActivities', COUNT(*) FROM economic_activities WHERE village_id = ?
       UNION ALL SELECT 'agriculturalProducts', COUNT(*) FROM village_agricultural_products WHERE village_id = ?
       UNION ALL SELECT 'relations', COUNT(*) FROM village_relations WHERE village_id = ? OR related_village_id = ?`,
      [villageId, villageId, villageId, villageId, villageId, villageId, villageId, villageId, villageId],
    );
    return Object.fromEntries(rows.filter((r) => Number(r.n) > 0).map((r) => [r.kind, Number(r.n)]));
  }
}

/** Ensure user-provided LIKE wildcards are treated as literal characters. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}
