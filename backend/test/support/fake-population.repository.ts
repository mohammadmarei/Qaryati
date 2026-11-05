import type { PopulationRecord } from '../../src/modules/population/entities/population-record.entity';
import { conflictKey } from '../../src/modules/population/population-rules';

const SORT_COLUMNS = { referenceYear: 'reference_year', population: 'population', createdAt: 'created_at' } as const;

/** In-memory PopulationRepository, including the "sources disagree" rule the real one does in SQL. */
export class FakePopulationRepository {
  rows = new Map<number, PopulationRecord>();
  /** Village ids that "exist" (the real repository checks the village table). */
  villages = new Set<number>([1]);
  private nextId = 1;

  clear() {
    this.rows.clear();
    this.villages = new Set([1]);
    this.nextId = 1;
  }

  async findById(id: number) {
    const row = this.rows.get(id);
    return row ? { ...row } : null;
  }
  async villageExists(villageId: number) {
    return this.villages.has(villageId);
  }
  async findPage(
    villageId: number,
    filter: { yearFrom?: number; yearTo?: number; sourceId?: number; typeOfFigure?: string },
    page: { page: number; limit: number },
    sort: { field: keyof typeof SORT_COLUMNS; direction: 'ASC' | 'DESC' }[],
  ): Promise<[PopulationRecord[], number]> {
    let all = [...this.rows.values()].filter((r) => r.village_id === villageId);
    if (filter.yearFrom !== undefined) all = all.filter((r) => r.reference_year >= filter.yearFrom!);
    if (filter.yearTo !== undefined) all = all.filter((r) => r.reference_year <= filter.yearTo!);
    if (filter.sourceId !== undefined) all = all.filter((r) => r.source_id === filter.sourceId);
    if (filter.typeOfFigure !== undefined) all = all.filter((r) => r.type_of_figure === filter.typeOfFigure);

    all.sort((a, b) => {
      for (const s of sort) {
        const col = SORT_COLUMNS[s.field];
        const diff = Number(a[col]) - Number(b[col]);
        if (diff !== 0) return s.direction === 'DESC' ? -diff : diff;
      }
      return a.id - b.id;
    });
    return [all.slice((page.page - 1) * page.limit, page.page * page.limit).map((r) => ({ ...r })), all.length];
  }
  async findDuplicate(
    f: Pick<PopulationRecord, 'village_id' | 'reference_year' | 'source_id' | 'type_of_figure'>,
    excludeId?: number,
  ) {
    return (
      [...this.rows.values()].find(
        (r) =>
          r.id !== excludeId &&
          r.village_id === f.village_id &&
          r.reference_year === f.reference_year &&
          r.source_id === f.source_id &&
          (r.type_of_figure ?? null) === (f.type_of_figure ?? null),
      ) ?? null
    );
  }
  /** Year + kind combinations of one village where the values differ. */
  async findConflictKeys(villageId: number): Promise<Set<string>> {
    const groups = new Map<string, Set<number>>();
    for (const r of this.rows.values()) {
      if (r.village_id !== villageId) continue;
      const key = conflictKey(r.reference_year, r.type_of_figure);
      groups.set(key, (groups.get(key) ?? new Set()).add(r.population));
    }
    return new Set([...groups].filter(([, values]) => values.size > 1).map(([key]) => key));
  }
  create(fields: Partial<PopulationRecord>) {
    return { created_at: new Date(), updated_at: new Date(), ...fields } as PopulationRecord;
  }
  async save(r: PopulationRecord) {
    if (!r.id) r.id = this.nextId++;
    this.rows.set(r.id, { ...r });
    return r;
  }
  async delete(id: number) {
    this.rows.delete(id);
  }
}