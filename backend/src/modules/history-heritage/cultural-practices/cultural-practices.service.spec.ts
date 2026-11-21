import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import { ConflictError, NotFoundError, ValidationFailedError } from '../../../common';
import type { CulturalPractice } from '../entities/cultural-practice.entity';
import type { ListCulturalPracticesQueryDto } from './dto/list-cultural-practices-query.dto';
import { CulturalPracticesService } from './cultural-practices.service';

function practice(fields: Partial<CulturalPractice> = {}): CulturalPractice {
  return {
    id: 4,
    village_id: 9,
    category: 'food',
    name_ar: 'المسخن',
    name_eng: 'Musakhan',
    description_ar: null,
    description_eng: null,
    source_id: null,
    created_at: new Date('2026-11-20T10:00:00Z'),
    updated_at: new Date('2026-11-20T10:00:00Z'),
    ...fields,
  } as CulturalPractice;
}

describe('CulturalPracticesService', () => {
  const manager = { tx: true };
  let repo: Record<string, jest.Mock>;
  let villages: { exists: jest.Mock };
  let sources: { assertExists: jest.Mock };
  let verification: Record<string, jest.Mock>;
  let audit: { record: jest.Mock };
  let service: CulturalPracticesService;

  beforeEach(() => {
    repo = {
      findById: jest.fn(async (id: number) => practice({ id })),
      findPage: jest.fn(async () => [[practice()], 1]),
      findDuplicate: jest.fn(async () => null),
      create: jest.fn((f: Partial<CulturalPractice>) => ({ ...f }) as CulturalPractice),
      save: jest.fn(async (p: CulturalPractice) => ({ ...p, id: p.id ?? 42 })),
      delete: jest.fn(),
    };
    villages = { exists: jest.fn(async () => true) };
    sources = { assertExists: jest.fn(async () => undefined) };
    verification = {
      request: jest.fn(),
      markChanged: jest.fn(),
      remove: jest.fn(),
      summaryFor: jest.fn(async () => ({ status: 'pending', verifiedAt: null })),
      summariesFor: jest.fn(async () => new Map()),
    };
    audit = { record: jest.fn() };
    const dataSource = { transaction: jest.fn((fn: (m: unknown) => unknown) => fn(manager)) } as unknown as DataSource;
    service = new CulturalPracticesService(dataSource, repo as never, villages as never, sources as never, verification as never, audit as never);
  });

  it('lists by category, then name, by default', async () => {
    const page = await service.listForVillage(9, { page: 1, limit: 20 } as ListCulturalPracticesQueryDto);
    expect(repo.findPage).toHaveBeenCalledWith(9, expect.any(Object), expect.any(Object), [
      { field: 'category', direction: 'ASC' },
      { field: 'nameAr', direction: 'ASC' },
    ]);
    expect(page.data[0]).toMatchObject({ category: 'food', nameAr: 'المسخن' });
  });

  it('saves a normalised practice, queues it for review and audits it', async () => {
    await service.create(9, { category: 'craft', nameAr: '  التطريز   الفلاحي ', descriptionAr: ' غرزة الصليب\n' });
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ village_id: 9, category: 'craft', name_ar: 'التطريز الفلاحي', description_ar: 'غرزة الصليب', source_id: null }),
      manager,
    );
    expect(verification.request).toHaveBeenCalledWith('cultural-practice', 42, manager);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ entityType: 'cultural-practice', action: 'create' }), manager);
  });

  it('is 404 for an unknown village, 400 for a missing source, 409 for a duplicate', async () => {
    villages.exists.mockResolvedValueOnce(false);
    await expect(service.create(99, { category: 'food', nameAr: 'x' })).rejects.toBeInstanceOf(NotFoundError);
    sources.assertExists.mockRejectedValueOnce(new ValidationFailedError([{ field: 'sourceId', messages: ['x'] }]));
    await expect(service.create(9, { category: 'food', nameAr: 'x', sourceId: 77 })).rejects.toBeInstanceOf(ValidationFailedError);
    repo.findDuplicate.mockResolvedValue(practice({ id: 3 }));
    await expect(service.create(9, { category: 'food', nameAr: 'المسخن' })).rejects.toBeInstanceOf(ConflictError);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('changes only the sent fields, sends the practice back to review, and excludes itself from duplicates', async () => {
    await service.update(4, { nameEng: 'Musakhan bread' });
    expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ name_ar: 'المسخن', name_eng: 'Musakhan bread' }), manager);
    expect(verification.markChanged).toHaveBeenCalledWith('cultural-practice', 4, manager);
    expect(repo.findDuplicate).toHaveBeenCalledWith(expect.any(Object), 4);
  });

  it('deletes the practice and its review entry together, and 404s an unknown one', async () => {
    await service.remove(4);
    expect(verification.remove).toHaveBeenCalledWith('cultural-practice', 4, manager);
    expect(repo.delete).toHaveBeenCalledWith(4, manager);
    repo.findById.mockResolvedValue(null);
    await expect(service.remove(99)).rejects.toBeInstanceOf(NotFoundError);
  });
});
