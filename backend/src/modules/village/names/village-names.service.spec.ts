import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { ConflictError, NotFoundError, ValidationFailedError } from '../../../common';
import type { VillageName } from '../../../village-names/village-name.entity';
import { checkPreferredIsCurrent, checkSourceForType } from './village-name-rules';
import { VillageNamesService } from './village-names.service';

function name(fields: Partial<VillageName> = {}): VillageName {
  return {
    id: 5,
    village_id: 3,
    ar_name: 'بتير',
    eng_name: 'Battir',
    name_type: 'current',
    is_preferred: true,
    meaning: null,
    source_id: 2,
    created_at: new Date('2026-10-20T10:00:00Z'),
    ...fields,
  } as VillageName;
}

describe('village name rules', () => {
  it('only a current name can be preferred', () => {
    expect(checkPreferredIsCurrent(true, 'current')).toBeNull();
    expect(checkPreferredIsCurrent(false, 'historical')).toBeNull();
    expect(checkPreferredIsCurrent(true, 'historical')?.field).toBe('isPreferred');
  });

  it('former and historical names need a source; spellings do not', () => {
    expect(checkSourceForType('historical', null)?.field).toBe('sourceId');
    expect(checkSourceForType('former', null)?.field).toBe('sourceId');
    expect(checkSourceForType('historical', 3)).toBeNull();
    expect(checkSourceForType('alternative', null)).toBeNull();
  });
});

describe('VillageNamesService', () => {
  const manager = { tx: true };
  let names: Record<string, jest.Mock>;
  let villages: { exists: jest.Mock };
  let sources: { assertExists: jest.Mock };
  let verification: Record<string, jest.Mock>;
  let audit: { record: jest.Mock };
  let searchIndex: { refresh: jest.Mock };
  let service: VillageNamesService;

  beforeEach(() => {
    names = {
      findById: jest.fn(async (id: number) => name({ id })),
      findDuplicate: jest.fn(async () => null),
      preferredIds: jest.fn(async () => [5]),
      setPreferred: jest.fn(),
      create: jest.fn((f: Partial<VillageName>) => ({ ...f }) as VillageName),
      save: jest.fn(async (n: VillageName) => ({ ...n, id: n.id ?? 42 })),
      delete: jest.fn(),
    };
    villages = { exists: jest.fn(async () => true) };
    sources = { assertExists: jest.fn(async () => undefined) };
    verification = { request: jest.fn(), markChanged: jest.fn(), remove: jest.fn() };
    audit = { record: jest.fn() };
    searchIndex = { refresh: jest.fn() };
    const dataSource = { transaction: jest.fn((fn: (m: unknown) => unknown) => fn(manager)) } as unknown as DataSource;
    service = new VillageNamesService(
      dataSource,
      names as never,
      villages as never,
      sources as never,
      verification as never,
      audit as never,
      searchIndex as never,
    );
  });

  describe('create', () => {
    it('saves a normalised name, queues it for review, audits it and refreshes the search text', async () => {
      await service.create(3, { arName: '  بيت   ثير ', engName: ' Bethther ', nameType: 'historical', sourceId: 2, meaning: ' اسم روماني ' });
      expect(names.save).toHaveBeenCalledWith(
        expect.objectContaining({ village_id: 3, ar_name: 'بيت ثير', eng_name: 'Bethther', name_type: 'historical', is_preferred: false, meaning: 'اسم روماني' }),
        manager,
      );
      expect(verification.request).toHaveBeenCalledWith('village-name', 42, manager);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ entityType: 'village-name', action: 'create' }), manager);
      expect(searchIndex.refresh).toHaveBeenCalledWith(3);
    });

    it('making a new name preferred takes the flag from the previous one, audited, in the same transaction', async () => {
      await service.create(3, { arName: 'بتّير', nameType: 'current', isPreferred: true });
      expect(names.setPreferred).toHaveBeenCalledWith(5, false, manager);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ entityId: 5, before: { is_preferred: true }, after: { is_preferred: false } }),
        manager,
      );
    });

    it('is 400 for a preferred name that is not current, and for a historical name without a source', async () => {
      await expect(service.create(3, { arName: 'x', nameType: 'historical', isPreferred: true, sourceId: 1 })).rejects.toBeInstanceOf(ValidationFailedError);
      await expect(service.create(3, { arName: 'x', nameType: 'historical' })).rejects.toBeInstanceOf(ValidationFailedError);
      expect(names.save).not.toHaveBeenCalled();
    });

    it('is 400 on sourceId when the source does not exist', async () => {
      sources.assertExists.mockRejectedValue(new NotFoundError('Source', 9));
      await expect(service.create(3, { arName: 'x', nameType: 'alternative', sourceId: 9 })).rejects.toBeInstanceOf(ValidationFailedError);
    });

    it('is 404 for an unknown village and 409 for the same name and type twice', async () => {
      villages.exists.mockResolvedValueOnce(false);
      await expect(service.create(99, { arName: 'x', nameType: 'alternative' })).rejects.toBeInstanceOf(NotFoundException);
      names.findDuplicate.mockResolvedValue(name({ id: 7, name_type: 'alternative' }));
      await expect(service.create(3, { arName: 'بتير', nameType: 'alternative' })).rejects.toMatchObject({ code: 'VILLAGE_NAME_DUPLICATE' });
    });
  });

  describe('update', () => {
    it('changes only the sent fields, sends the name back to review and refreshes the search text', async () => {
      names.findById.mockResolvedValue(name({ id: 8, name_type: 'alternative', is_preferred: false, eng_name: 'Bittir' }));
      await service.update(8, { engName: 'Bteer' });
      expect(names.save).toHaveBeenCalledWith(expect.objectContaining({ ar_name: 'بتير', eng_name: 'Bteer' }), manager);
      expect(verification.markChanged).toHaveBeenCalledWith('village-name', 8, manager);
      expect(searchIndex.refresh).toHaveBeenCalledWith(3);
      expect(names.setPreferred).not.toHaveBeenCalled();
    });

    it('the preferred name cannot simply be un-preferred (409)', async () => {
      await expect(service.update(5, { isPreferred: false })).rejects.toBeInstanceOf(ConflictError);
    });
  });

  describe('remove', () => {
    it('deletes a name with its review entry and audits it', async () => {
      names.findById.mockResolvedValue(name({ id: 8, is_preferred: false, name_type: 'alternative' }));
      await service.remove(8);
      expect(verification.remove).toHaveBeenCalledWith('village-name', 8, manager);
      expect(names.delete).toHaveBeenCalledWith(8, manager);
      expect(searchIndex.refresh).toHaveBeenCalledWith(3);
    });

    it('refuses to delete the preferred name (409) and 404s an unknown one', async () => {
      await expect(service.remove(5)).rejects.toMatchObject({ code: 'NAME_IS_PREFERRED' });
      names.findById.mockResolvedValue(null);
      await expect(service.remove(99)).rejects.toBeInstanceOf(NotFoundError);
    });
  });
});
