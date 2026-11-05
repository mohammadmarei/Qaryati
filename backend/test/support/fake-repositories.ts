import type { AuditLog } from '../../src/modules/audit-log/entities/audit-log.entity';
import type { Source } from '../../src/modules/sources-provenance/entities/source.entity';
import type { Verification } from '../../src/modules/sources-provenance/entities/verification.entity';

/** In-memory stand-ins for the repositories every write path touches. */

export class FakeSourcesRepository {
  rows = new Map<number, Source>();
  usage: Record<string, number> = {};
  private nextId = 1;

  clear() {
    this.rows.clear();
    this.usage = {};
    this.nextId = 1;
  }
  async findById(id: number) {
    return this.rows.get(id) ?? null;
  }
  async findPage(filter: { q?: string; type?: string }, page: { page: number; limit: number }) {
    let all = [...this.rows.values()];
    if (filter.type) all = all.filter((s) => s.source_type === filter.type);
    if (filter.q) all = all.filter((s) => s.title.toLowerCase().includes(filter.q!.toLowerCase()));
    return [all.slice((page.page - 1) * page.limit, page.page * page.limit), all.length] as [Source[], number];
  }
  async findDuplicate(f: Source, excludeId?: number) {
    return (
      [...this.rows.values()].find(
        (s) =>
          s.id !== excludeId &&
          s.title.toLowerCase() === f.title.toLowerCase() &&
          s.publication_date === f.publication_date &&
          s.author === f.author &&
          s.organization === f.organization,
      ) ?? null
    );
  }
  async countReferences() {
    return { ...this.usage };
  }
  create(fields: Partial<Source>) {
    return { author: null, organization: null, url: null, reference: null, publication_date: null, accessed_at: null, notes_ar: null, notes_eng: null, ...fields } as Source;
  }
  async save(s: Source) {
    if (!s.id) Object.assign(s, { id: this.nextId++, created_at: new Date() });
    this.rows.set(s.id, s);
    return s;
  }
  async delete(id: number) {
    this.rows.delete(id);
  }
}

export class FakeVerificationsRepository {
  rows = new Map<number, Verification>();
  private nextId = 1;

  clear() {
    this.rows.clear();
    this.nextId = 1;
  }
  async findById(id: number) {
    return this.rows.get(id) ?? null;
  }
  async findFor(type: string, id: number) {
    return [...this.rows.values()].find((v) => v.entity_type === type && v.entity_id === id) ?? null;
  }
  async findManyFor(type: string, ids: number[]) {
    return [...this.rows.values()].filter((v) => v.entity_type === type && ids.includes(v.entity_id));
  }
  async findPage(filter: { status?: string }) {
    const all = [...this.rows.values()].filter((v) => !filter.status || v.status === filter.status);
    return [all, all.length] as [Verification[], number];
  }
  create(fields: Partial<Verification>) {
    return { status: 'pending', notes: null, verified_by: null, verified_at: null, ...fields } as Verification;
  }
  async save(v: Verification) {
    if (!v.id) v.id = this.nextId++;
    this.rows.set(v.id, v);
    return v;
  }
  async deleteFor(type: string, id: number) {
    for (const v of this.rows.values()) if (v.entity_type === type && v.entity_id === id) this.rows.delete(v.id);
  }
}

export class FakeAuditLogsRepository {
  rows: AuditLog[] = [];

  clear() {
    this.rows = [];
  }
  async insert(fields: Omit<AuditLog, 'id' | 'created_at'>) {
    const row = { ...fields, id: this.rows.length + 1, created_at: new Date() } as AuditLog;
    this.rows.push(row);
    return row;
  }
  async findById(id: number) {
    return this.rows.find((r) => r.id === id) ?? null;
  }
  async findPage(f: { entityType?: string; entityId?: number; userId?: number; action?: string }) {
    const all = this.rows
      .filter((r) => (!f.entityType || r.entity_type === f.entityType) && (!f.entityId || r.entity_id === f.entityId))
      .filter((r) => (!f.userId || r.users_id === f.userId) && (!f.action || r.action === f.action))
      .reverse();
    return [all, all.length] as [AuditLog[], number];
  }
}