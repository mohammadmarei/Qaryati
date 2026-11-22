import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { missingFields, PROFILE_SECTION_LIMIT, VillageProfileService } from './village-profile.service';

const emptyPage = (totalItems = 0) => ({
  data: [],
  meta: { page: 1, limit: PROFILE_SECTION_LIMIT, totalItems, totalPages: totalItems ? 1 : 0 },
});

const village = {
  id: 3,
  current_name: 'بتير',
  latitude: '31.7300',
  longitude: '35.1400',
  governorate_id: 4,
  elevation_meters: 700,
  land_area_dunums: null,
  governorate: null,
  names: [],
};

describe('VillageProfileService', () => {
  let villages: { findOne: jest.Mock };
  let sections: Record<'population' | 'events' | 'landmarks' | 'facilities' | 'activities' | 'products' | 'culture' | 'relations', { listForVillage: jest.Mock }>;
  let service: VillageProfileService;
  let verification: { summaryFor: jest.Mock };

  beforeEach(() => {
    villages = { findOne: jest.fn(async () => village) };
    verification = { summaryFor: jest.fn(async () => ({ status: 'verified', verifiedAt: '2026-10-01T00:00:00.000Z' })) };
    const section = (total = 0) => ({ listForVillage: jest.fn(async () => emptyPage(total)) });
    sections = {
      population: section(8),
      events: section(0),
      landmarks: section(),
      facilities: section(),
      activities: section(),
      products: section(),
      culture: section(),
      relations: section(),
    };
    service = new VillageProfileService(
      villages as never,
      sections.population as never,
      sections.events as never,
      sections.landmarks as never,
      sections.facilities as never,
      sections.activities as never,
      sections.products as never,
      verification as never,
      sections.culture as never,
      sections.relations as never,
    );
  });

  it('composes every section of the page, each with the first page of up to 100 items', async () => {
    const { profile, cached } = await service.get(3);

    expect(cached).toBe(false);
    expect(profile.village).toBe(village);
    for (const s of Object.values(sections)) {
      expect(s.listForVillage).toHaveBeenCalledWith(3, { page: 1, limit: PROFILE_SECTION_LIMIT });
    }
    expect(profile.missing).toEqual(['landArea', 'history']);
  });

  it('includes the review state of the village itself', async () => {
    const { profile } = await service.get(3);
    expect(verification.summaryFor).toHaveBeenCalledWith('village', 3);
    expect(profile.verification).toEqual({ status: 'verified', verifiedAt: '2026-10-01T00:00:00.000Z' });
  });

  it('refresh skips the cached copy and caches the new one', async () => {
    await service.get(3);
    const refreshed = await service.get(3, { refresh: true });
    expect(refreshed.cached).toBe(false);
    expect(villages.findOne).toHaveBeenCalledTimes(2);
    const after = await service.get(3);
    expect(after.cached).toBe(true);
    expect(villages.findOne).toHaveBeenCalledTimes(2);
  });

  it('answers the second request for the same village from the cache', async () => {
    await service.get(3);
    const second = await service.get(3);

    expect(second.cached).toBe(true);
    expect(villages.findOne).toHaveBeenCalledTimes(1);
    expect(sections.population.listForVillage).toHaveBeenCalledTimes(1);
  });

  it('loads a burst of concurrent requests for one village only once', async () => {
    await Promise.all([service.get(3), service.get(3), service.get(3)]);
    expect(villages.findOne).toHaveBeenCalledTimes(1);
  });

  it('does not read the sections, nor cache anything, for an unknown village', async () => {
    villages.findOne.mockRejectedValue(new NotFoundException('Village with ID 99 was not found'));

    await expect(service.get(99)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.get(99)).rejects.toBeInstanceOf(NotFoundException);
    expect(sections.population.listForVillage).not.toHaveBeenCalled();
    expect(villages.findOne).toHaveBeenCalledTimes(2);
  });
});

describe('missingFields', () => {
  const complete = {
    latitude: '31.7',
    longitude: '35.1',
    governorate_id: 1,
    elevation_meters: 0,
    land_area_dunums: 1200,
  };

  it('is empty for a fully documented village; 0 is a value, not missing', () => {
    expect(missingFields(complete as never, { population: 3, historicalEvents: 1 })).toEqual([]);
  });

  it('lists every gap', () => {
    expect(
      missingFields(
        { latitude: null, longitude: '35.1', governorate_id: null, elevation_meters: null, land_area_dunums: null } as never,
        { population: 0, historicalEvents: 0 },
      ),
    ).toEqual(['coordinates', 'governorate', 'elevation', 'landArea', 'population', 'history']);
  });
});
