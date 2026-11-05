import type { Governorate } from '../../src/governorates/governorate.entity';
import type { QueryVillagesDto } from '../../src/modules/village/dto/query-villages.dto';
import type { Village } from '../../src/modules/village/entities/village.entity';

/**
 * In-memory VillageRepository. Reads return copies, like a real repository returns fresh
 * entities, so a rejected update never leaves half-applied changes behind.
 */
export class FakeVillageRepository {
  rows = new Map<number, Village>();
  governorates = new Map<number, Governorate>([
    [1, { id: 1, name: 'نابلس', name_eng: 'Nablus' } as unknown as Governorate],
    [2, { id: 2, name: 'رام الله', name_eng: 'Ramallah' } as unknown as Governorate],
  ]);
  /** What `countContent` reports, e.g. `{ 'population-record': 2 }`. */
  content: Record<string, number> = {};
  private nextId = 1;

  clear() {
    this.rows.clear();
    this.content = {};
    this.nextId = 1;
  }

  async findPage(query: QueryVillagesDto, page: { page: number; limit: number }): Promise<[Village[], number]> {
    let all = [...this.rows.values()];
    if (query.search?.trim()) {
      const s = query.search.trim().toLowerCase();
      all = all.filter((v) => [v.current_name, v.english_name].some((n) => n?.toLowerCase().includes(s)));
    }
    if (query.governorateId) all = all.filter((v) => v.governorate_id === Number(query.governorateId));
    if (query.administrativeArea) all = all.filter((v) => v.administrative_area === query.administrativeArea);

    const key = (query.sortBy ?? 'id') as keyof Village;
    const dir = query.order?.toUpperCase() === 'DESC' ? -1 : 1;
    all.sort((a, b) => String(a[key] ?? '').localeCompare(String(b[key] ?? ''), undefined, { numeric: true }) * dir);

    return [all.slice((page.page - 1) * page.limit, page.page * page.limit).map((v) => ({ ...v })), all.length];
  }
  async findById(id: number) {
    const row = this.rows.get(id);
    return row ? { ...row } : null;
  }
  async findGovernorate(villageId: number) {
    const governorateId = this.rows.get(villageId)?.governorate_id;
    return governorateId ? (this.governorates.get(governorateId) ?? null) : null;
  }
  async findNames(_villageId: number) {
    return [];
  }
  async exists(id: number) {
    return this.rows.has(id);
  }
  async governorateExists(id: number) {
    return this.governorates.has(id);
  }
  async findDuplicate(v: Village, excludeId?: number) {
    return (
      [...this.rows.values()].find(
        (r) =>
          r.id !== excludeId &&
          r.current_name.toLowerCase() === v.current_name.toLowerCase() &&
          (r.governorate_id ?? null) === (v.governorate_id ?? null),
      ) ?? null
    );
  }
  async countContent() {
    return { ...this.content };
  }
  create(fields: Partial<Village>) {
    return {
      english_name: null,
      name_origin_ar: null,
      name_origin_eng: null,
      arabic_description: null,
      eng_description: null,
      historical_overview_ar: null,
      historical_overview_eng: null,
      latitude: null,
      longitude: null,
      governorate_id: null,
      administrative_area: null,
      elevation_meters: null,
      land_area_dunums: null,
      image: null,
      alt_image: null,
      ...fields,
    } as Village;
  }
  async save(v: Village) {
    if (!v.id) Object.assign(v, { id: this.nextId++, created_at: new Date(), updated_at: new Date() });
    this.rows.set(v.id, { ...v });
    return v;
  }
  async delete(id: number) {
    this.rows.delete(id);
  }
}

/** The real index runs raw SQL against MySQL; e2e only needs to know it was asked to refresh. */
export const fakeSearchIndex = { refresh: jest.fn(async () => undefined), rebuildAll: jest.fn(async () => 0) };