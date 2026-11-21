import { Injectable } from '@nestjs/common';
import { TtlCache, type PageRequest } from '../../common';
import {
  EconomicActivitiesService,
  FacilitiesService,
  VillageProductsService,
} from '../economy-facilities';
import { CulturalPracticesService, HistoricalEventsService, LandmarksService } from '../history-heritage';
import { VillageRelationsService } from '../geography';
import { PopulationService } from '../population';
import { VerificationService } from '../sources-provenance';
import { VillageService } from '../village/village.service';

/** How long a composed profile is served from memory. Edits show on the profile within this time. */
export const PROFILE_CACHE_TTL_MS = 30_000;
/** At most this many profiles are kept; the least recently used ones are dropped first. */
export const PROFILE_CACHE_MAX_ENTRIES = 1_000;
/** Each section returns at most this many items; the section endpoints page through the rest. */
export const PROFILE_SECTION_LIMIT = 100;

type Unwrap<T> = T extends Promise<infer U> ? U : T;
type VillageDetails = Unwrap<ReturnType<VillageService['findOne']>>;
type ListOf<S extends { listForVillage: (...args: never[]) => unknown }> = Unwrap<
  ReturnType<S['listForVillage']>
>;

export interface VillageProfile {
  village: VillageDetails;
  /** Review state of the village record itself (`null` when it has no review entry). */
  verification: Unwrap<ReturnType<VerificationService['summaryFor']>>;
  population: ListOf<PopulationService>;
  historicalEvents: ListOf<HistoricalEventsService>;
  landmarks: ListOf<LandmarksService>;
  culturalPractices: ListOf<CulturalPracticesService>;
  /** Nearby villages with distances (geography module); a pair may appear twice when sources disagree. */
  relations: ListOf<VillageRelationsService>;
  facilities: ListOf<FacilitiesService>;
  economicActivities: ListOf<EconomicActivitiesService>;
  agriculturalProducts: ListOf<VillageProductsService>;
  /** What is not documented yet (ADR-0008, decision 10), so editors can fill the gaps on purpose. */
  missing: string[];
  generatedAt: string;
}

/**
 * The whole village page in one read-only response (architecture document: `village-profile`).
 *
 * Without it, the frontend sends one request per section (village, names, population, events, landmarks,
 * facilities, economy, crops): eight round trips and about 35 queries per page. The profile composes
 * the same section services, so every rule (sorting, conflict flags, review status) stays in its module,
 * runs the sections in parallel, and keeps the result in a short TTL cache: popular villages are opened
 * far more often than they are edited (feature/performance report, ADR-0011).
 *
 * Concurrent requests for the same uncached village share one load (TtlCache.getOrLoad), so a burst of
 * visitors does not run the queries many times. Errors, such as an unknown village (404), are not cached.
 */
@Injectable()
export class VillageProfileService {
  private readonly cache = new TtlCache<VillageProfile>(PROFILE_CACHE_TTL_MS, PROFILE_CACHE_MAX_ENTRIES);

  constructor(
    private readonly villages: VillageService,
    private readonly population: PopulationService,
    private readonly events: HistoricalEventsService,
    private readonly landmarks: LandmarksService,
    private readonly facilities: FacilitiesService,
    private readonly activities: EconomicActivitiesService,
    private readonly products: VillageProductsService,
    private readonly verification: VerificationService,
    private readonly culture: CulturalPracticesService,
    private readonly relations: VillageRelationsService,
  ) {}

  /**
   * `refresh: true` skips the cached copy, loads the profile again and caches the new one. The dashboard asks
   * for it (with `Cache-Control: no-cache`) right after an edit, so the editor sees the change at once.
   */
  async get(villageId: number, options: { refresh?: boolean } = {}): Promise<{ profile: VillageProfile; cached: boolean }> {
    const key = String(villageId);
    if (options.refresh) {
      const profile = await this.load(villageId);
      this.cache.set(key, profile);
      return { profile, cached: false };
    }
    const { value, hit } = await this.cache.getOrLoad(key, () => this.load(villageId));
    return { profile: value, cached: hit };
  }

  private async load(villageId: number): Promise<VillageProfile> {
    // The village first: an unknown id is a 404 before any section is read.
    const village = await this.villages.findOne(villageId);
    const page = (): PageRequest => ({ page: 1, limit: PROFILE_SECTION_LIMIT });

    const [verification, population, historicalEvents, landmarks, facilities, economicActivities, agriculturalProducts, culturalPractices, relations] =
      await Promise.all([
        this.verification.summaryFor('village', villageId),
        this.population.listForVillage(villageId, page() as Parameters<PopulationService['listForVillage']>[1]),
        this.events.listForVillage(villageId, page() as Parameters<HistoricalEventsService['listForVillage']>[1]),
        this.landmarks.listForVillage(villageId, page() as Parameters<LandmarksService['listForVillage']>[1]),
        this.facilities.listForVillage(villageId, page() as Parameters<FacilitiesService['listForVillage']>[1]),
        this.activities.listForVillage(villageId, page() as Parameters<EconomicActivitiesService['listForVillage']>[1]),
        this.products.listForVillage(villageId, page() as Parameters<VillageProductsService['listForVillage']>[1]),
        this.culture.listForVillage(villageId, page() as Parameters<CulturalPracticesService['listForVillage']>[1]),
        this.relations.listForVillage(villageId, page() as Parameters<VillageRelationsService['listForVillage']>[1]),
      ]);

    return {
      village,
      verification,
      population,
      historicalEvents,
      landmarks,
      culturalPractices,
      relations,
      facilities,
      economicActivities,
      agriculturalProducts,
      missing: missingFields(village, {
        population: population.meta.totalItems,
        historicalEvents: historicalEvents.meta.totalItems,
      }),
      generatedAt: new Date().toISOString(),
    };
  }
}

/** ADR-0008 decision 10: the profile lists what is not documented yet. `0` is a value, only `null` is missing. */
export function missingFields(
  village: Pick<VillageDetails, 'latitude' | 'longitude' | 'elevation_meters' | 'land_area_dunums' | 'governorate_id'>,
  counts: { population: number; historicalEvents: number },
): string[] {
  const missing: string[] = [];
  if (village.latitude === null || village.longitude === null) missing.push('coordinates');
  if (village.governorate_id === null) missing.push('governorate');
  if (village.elevation_meters === null) missing.push('elevation');
  if (village.land_area_dunums === null) missing.push('landArea');
  if (counts.population === 0) missing.push('population');
  if (counts.historicalEvents === 0) missing.push('history');
  return missing;
}
