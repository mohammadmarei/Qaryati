import 'reflect-metadata';
import { CHECKS, CONFLICT_TYPES } from './data-quality-rules';
import type { ConflictGroupRow, ConflictMemberRow, DataQualityRepository } from './data-quality.repository';
import { DataQualityService } from './data-quality.service';

const page = { page: 1, limit: 20 };

function member(fields: Partial<ConflictMemberRow>): ConflictMemberRow {
  return {
    type: 'population-record',
    villageId: 3,
    k1: '2007',
    k2: 'census',
    recordId: 1,
    value: 4390,
    sourceId: 1,
    sourceTitle: 'Census 2007',
    verificationId: null,
    verificationStatus: null,
    auditAction: null,
    auditUserId: null,
    auditUserName: null,
    auditAt: null,
    ...fields,
  };
}

describe('DataQualityService', () => {
  let repo: jest.Mocked<DataQualityRepository>;
  let service: DataQualityService;

  beforeEach(() => {
    repo = {
      findConflictGroups: jest.fn(async () => [[], 0] as [ConflictGroupRow[], number]),
      findConflictMembers: jest.fn(async () => []),
      countOpenConflicts: jest.fn(async () => 2),
      findIssues: jest.fn(async () => [[], 0]),
      countIssues: jest.fn(async () => 1),
      findIncomplete: jest.fn(async () => [[], 0]),
      countMissing: jest.fn(async () => ({
        total: 10,
        complete: 6,
        missing: { coordinates: 1, governorate: 0, elevation: 3, landArea: 2, population: 0, history: 1 },
      })),
      villageNames: jest.fn(async () => new Map([[3, 'بتير']])),
    } as unknown as jest.Mocked<DataQualityRepository>;
    service = new DataQualityService(repo);
  });

  describe('conflicts', () => {
    it('lists open conflicts of every type by default', async () => {
      await service.conflicts(page);
      expect(repo.findConflictGroups).toHaveBeenCalledWith(CONFLICT_TYPES, null, 'open', page);
    });

    it('groups the values of each fact with their source, review status and latest audit entry', async () => {
      repo.findConflictGroups.mockResolvedValue([[{ type: 'population-record', villageId: 3, k1: '2007', k2: 'census', open: true }], 1]);
      repo.findConflictMembers.mockResolvedValue([
        member({ recordId: 8 }),
        member({
          recordId: 27,
          value: 4600,
          sourceId: 2,
          sourceTitle: 'Battir book',
          verificationId: 13,
          verificationStatus: 'pending',
          auditAction: 'create',
          auditUserId: 4,
          auditUserName: 'Yousef Amer',
          auditAt: new Date('2026-10-29T20:55:50Z'),
        }),
        member({ k1: '1997', recordId: 99 }), // another group: must not be mixed in
      ]);

      const res = await service.conflicts({ ...page, type: 'population-record', villageId: 3 });

      expect(repo.findConflictGroups).toHaveBeenCalledWith(['population-record'], 3, 'open', expect.anything());
      expect(res.meta.totalItems).toBe(1);
      expect(res.data[0]).toEqual({
        type: 'population-record',
        village: { id: 3, name: 'بتير' },
        key: { referenceYear: 2007, typeOfFigure: 'census' },
        field: 'population',
        open: true,
        values: [
          { recordId: 8, value: 4390, source: { id: 1, title: 'Census 2007' }, verification: null, lastChange: null },
          {
            recordId: 27,
            value: 4600,
            source: { id: 2, title: 'Battir book' },
            verification: { id: 13, status: 'pending' },
            lastChange: { action: 'create', userId: 4, userName: 'Yousef Amer', at: '2026-10-29T20:55:50.000Z' },
          },
        ],
      });
    });

    it('describes the key of each kind of conflict', async () => {
      repo.findConflictGroups.mockResolvedValue([
        [
          { type: 'historical-event', villageId: 3, k1: 'إدراج بتير', k2: '', open: false },
          { type: 'village-relation', villageId: 3, k1: '3', k2: '4', open: true },
          { type: 'population-record', villageId: 3, k1: '1945', k2: '', open: true },
        ],
        3,
      ]);
      const res = await service.conflicts({ ...page, status: 'all' });
      expect(res.data.map((g) => [g.field, g.key])).toEqual([
        ['eventDate', { title: 'إدراج بتير' }],
        ['distanceKm', { villageId: 3, relatedVillageId: 4 }],
        ['population', { referenceYear: 1945, typeOfFigure: null }],
      ]);
    });
  });

  describe('issues', () => {
    it('runs every check by default and explains each issue', async () => {
      repo.findIssues.mockResolvedValue([
        [
          {
            check: 'population-jump',
            villageId: 3,
            recordType: 'population-record',
            recordId: 28,
            details: { previousYear: 2017, previousPopulation: 1800, year: 2022, population: 25000 },
          },
        ],
        1,
      ]);
      const res = await service.issues(page);
      expect(repo.findIssues).toHaveBeenCalledWith(CHECKS, null, page);
      expect(res.data[0]).toMatchObject({
        check: 'population-jump',
        village: { id: 3, name: 'بتير' },
        message: 'Population changes from 1800 (2017) to 25000 (2022): more than 10 times',
      });
    });

    it('can run one check for one village', async () => {
      await service.issues({ ...page, check: 'self-relation', villageId: 5 });
      expect(repo.findIssues).toHaveBeenCalledWith(['self-relation'], 5, expect.anything());
    });
  });

  it('lists incomplete villages with what is missing', async () => {
    repo.findIncomplete.mockResolvedValue([[{ villageId: 2, name: 'دير استيا', governorateId: 6, missing: ['elevation', 'landArea'] }], 1]);
    const res = await service.incomplete({ ...page, missing: ['elevation'], governorateId: 6 });
    expect(repo.findIncomplete).toHaveBeenCalledWith(['elevation'], 6, expect.anything());
    expect(res.data).toEqual([{ village: { id: 2, name: 'دير استيا', governorateId: 6 }, missing: ['elevation', 'landArea'] }]);
  });

  describe('summary', () => {
    it('counts open conflicts, issues and gaps', async () => {
      const res = await service.summary();
      expect(res.villages).toEqual({ total: 10, complete: 6 });
      expect(Object.values(res.openConflicts)).toEqual([2, 2, 2]);
      expect(Object.keys(res.issues)).toEqual([...CHECKS]);
      expect(res.missing.elevation).toBe(3);
    });

    it('is computed once a minute, not on every request', async () => {
      await service.summary();
      await service.summary();
      expect(repo.countMissing).toHaveBeenCalledTimes(1);
    });
  });
});
