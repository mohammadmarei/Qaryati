import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Village } from './entities/village.entity';
import { VillageName } from '../../village-names/village-name.entity';
import { Governorate } from '../../governorates/governorate.entity';
import { QueryVillagesDto } from './dto/query-villages.dto';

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
    const qb = this.villages().createQueryBuilder('village');

    if (query.search?.trim()) {
      const search = `%${escapeLike(query.search.trim())}%`;
      qb.andWhere(
        `(village.current_name LIKE :search
          OR village.english_name LIKE :search
          OR EXISTS (
            SELECT 1 FROM village_name vn
            WHERE vn.village_id = village.id
              AND (vn.ar_name LIKE :search OR vn.eng_name LIKE :search)
          ))`,
        { search },
      );
    }

    if (query.governorateId !== undefined && query.governorateId !== '') {
      const governorateId = Number(query.governorateId);
      qb.andWhere('village.governorate_id = :governorateId', { governorateId });
    }

    if (query.administrativeArea?.trim()) {
      qb.andWhere('village.administrative_area LIKE :area', {
        area: `%${escapeLike(query.administrativeArea.trim())}%`,
      });
    }

    const requestedSort = query.sortBy ?? 'current_name';
    const sortColumn = SORT_COLUMNS[requestedSort] ?? SORT_COLUMNS.current_name;
    const order = query.order?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

    // Keep a deterministic secondary order when multiple rows share the same value.
    qb.orderBy(sortColumn, order).addOrderBy('village.id', 'ASC');
    qb.skip((page.page - 1) * page.limit).take(page.limit);

    return qb.getManyAndCount();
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
}

/** Ensure user-provided LIKE wildcards are treated as literal characters. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}
