import 'reflect-metadata';
import { BusinessRuleError, ValidationFailedError } from '../../common';
import type { GeoService } from '../geo-provider';
import type { VerificationService } from '../sources-provenance';
import type { VillageService } from '../village/village.service';
import { GeographyService } from './geography.service';

function villageRow(fields: Record<string, unknown> = {}): never {
  return {
    id: 3,
    current_name: 'بتير',
    latitude: '31.724000',
    longitude: '35.126000',
    elevation_meters: '700.00',
    land_area_dunums: null,
    governorate_id: 2,
    administrative_area: null,
    record_status: 'published',
    ...fields,
  } as never;
}

describe('GeographyService', () => {
  let villages: jest.Mocked<VillageService>;
  let verification: jest.Mocked<VerificationService>;
  let geo: jest.Mocked<GeoService>;
  let service: GeographyService;

  beforeEach(() => {
    villages = { findOne: jest.fn(async () => villageRow()), update: jest.fn() } as unknown as jest.Mocked<VillageService>;
    verification = { summaryFor: jest.fn(async () => null) } as unknown as jest.Mocked<VerificationService>;
    geo = {
      elevation: jest.fn(async () => ({ provider: 'open-meteo', cached: false, latitude: 31.7, longitude: 35.1, elevationM: 690 })),
    } as unknown as jest.Mocked<GeoService>;
    service = new GeographyService(villages, verification, geo);
  });

  describe('get', () => {
    it('returns numbers, lists the gaps and has no warnings for a point inside the region', async () => {
      await expect(service.get(3)).resolves.toMatchObject({
        latitude: 31.724,
        elevationMeters: 700,
        landAreaDunums: null,
        missing: ['landArea'],
        warnings: [],
      });
    });

    it('flags coordinates outside the region', async () => {
      villages.findOne.mockResolvedValue(villageRow({ latitude: '48.850000', longitude: '2.350000' }));
      expect((await service.get(3)).warnings).toEqual(['coordinates-outside-region']);
    });

    it('lists every gap for a village with nothing documented', async () => {
      villages.findOne.mockResolvedValue(
        villageRow({ latitude: null, longitude: null, elevation_meters: null, land_area_dunums: null }),
      );
      expect((await service.get(3)).missing).toEqual(['coordinates', 'elevation', 'landArea']);
    });
  });

  describe('update', () => {
    it('sends only the geographic fields that were given to the village module, then returns the result', async () => {
      await service.update(3, { elevationMeters: 705.5, landAreaDunums: null });
      expect(villages.update).toHaveBeenCalledWith(3, { elevationMeters: 705.5, landAreaDunums: null });
    });

    it('is 400 for an empty body', async () => {
      await expect(service.update(3, {})).rejects.toBeInstanceOf(ValidationFailedError);
      expect(villages.update).not.toHaveBeenCalled();
    });
  });

  describe('suggestions (decision 11: nothing is written)', () => {
    it('suggests the provider elevation and shows the difference', async () => {
      const result = await service.suggestions(3);
      expect(result.elevation).toEqual({ currentMeters: 700, suggestedMeters: 690, differenceMeters: 10, differsFromProvider: false });
      expect(villages.update).not.toHaveBeenCalled();
    });

    it('flags a stored elevation more than 100 m from the provider', async () => {
      geo.elevation.mockResolvedValue({ provider: 'open-meteo', cached: true, latitude: 31.7, longitude: 35.1, elevationM: 450 });
      expect((await service.suggestions(3)).elevation.differsFromProvider).toBe(true);
    });

    it('still suggests when the village has no elevation yet', async () => {
      villages.findOne.mockResolvedValue(villageRow({ elevation_meters: null }));
      expect((await service.suggestions(3)).elevation).toMatchObject({ currentMeters: null, suggestedMeters: 690, differenceMeters: null });
    });

    it('is 422 when the village has no coordinates', async () => {
      villages.findOne.mockResolvedValue(villageRow({ latitude: null, longitude: null }));
      await expect(service.suggestions(3)).rejects.toBeInstanceOf(BusinessRuleError);
      expect(geo.elevation).not.toHaveBeenCalled();
    });
  });
});
