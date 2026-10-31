import { Injectable, Logger } from '@nestjs/common';
import { BusinessRuleError, ValidationFailedError } from '../../common';
import { GeoService } from '../geo-provider';
import { VerificationService } from '../sources-provenance';
import { VillageService } from '../village/village.service';
import type { UpdateVillageDto } from '../village/dto/update-village.dto';
import type { GeographyResponse, GeographySuggestionsResponse } from './dto/geography.response';
import type { UpdateGeographyDto } from './dto/update-geography.dto';
import {
  ELEVATION_DIFFERENCE_METERS,
  geographyWarnings,
  missingGeography,
  toNumber,
  type Point,
} from './geography-rules';

/**
 * Geographic facts of a village: coordinates, elevation and land area (ADR-0008).
 *
 * These are single-valued columns on the village row, so the village module owns them. Writing goes through
 * `VillageService.update`, which keeps the rules in one place: latitude and longitude come together, a published
 * village keeps its coordinates, the change is written to the audit log with the old and new value, and the
 * village goes back to the review queue (decision 3).
 *
 * What this module adds: the "missing" list (decision 10), the plausibility warning for coordinates outside the
 * region (decision 4), and suggestions from the external provider that are never saved on their own (decision 11).
 */
@Injectable()
export class GeographyService {
  private readonly logger = new Logger(GeographyService.name);

  constructor(
    private readonly villages: VillageService,
    private readonly verification: VerificationService,
    private readonly geo: GeoService,
  ) {}

  async get(villageId: number): Promise<GeographyResponse> {
    const village = await this.villages.findOne(villageId);
    const verification = await this.verification.summaryFor('village', villageId);
    const point = this.pointOf(village);
    return {
      villageId: village.id,
      currentName: village.current_name,
      latitude: toNumber(village.latitude),
      longitude: toNumber(village.longitude),
      elevationMeters: toNumber(village.elevation_meters),
      landAreaDunums: toNumber(village.land_area_dunums),
      governorateId: village.governorate_id,
      administrativeArea: village.administrative_area,
      recordStatus: village.record_status,
      missing: missingGeography(village),
      warnings: geographyWarnings(point),
      verification,
    };
  }

  async update(villageId: number, dto: UpdateGeographyDto): Promise<GeographyResponse> {
    const changes: UpdateVillageDto = {};
    if (dto.latitude !== undefined) changes.latitude = dto.latitude;
    if (dto.longitude !== undefined) changes.longitude = dto.longitude;
    if (dto.elevationMeters !== undefined) changes.elevationMeters = dto.elevationMeters;
    if (dto.landAreaDunums !== undefined) changes.landAreaDunums = dto.landAreaDunums;
    if (Object.keys(changes).length === 0) {
      throw new ValidationFailedError([
        { field: 'body', messages: ['Send at least one of latitude, longitude, elevationMeters, landAreaDunums'] },
      ]);
    }

    await this.villages.update(villageId, changes);
    this.logger.log({ msg: 'Village geography updated', villageId, fields: Object.keys(changes) });
    return this.get(villageId);
  }

  /**
   * Elevation suggested by the external provider for the village's coordinates, next to the stored value.
   * Nothing is written: an editor confirms the value with `PATCH /villages/:id/geography` (decision 11).
   * A stored elevation more than 100 m away from the provider's is flagged (decision 4).
   */
  async suggestions(villageId: number): Promise<GeographySuggestionsResponse> {
    const village = await this.villages.findOne(villageId);
    const point = this.pointOf(village);
    if (point === null) {
      throw new BusinessRuleError(
        'The village has no coordinates yet; save them before asking for an elevation suggestion',
        'VILLAGE_NO_COORDINATES',
        [{ field: 'coordinates', messages: ['latitude and longitude are required'] }],
      );
    }

    const result = await this.geo.elevation(point);
    const current = toNumber(village.elevation_meters);
    const difference =
      current !== null && result.elevationM !== null ? Math.round((current - result.elevationM) * 100) / 100 : null;
    return {
      villageId,
      provider: result.provider,
      cached: result.cached,
      elevation: {
        currentMeters: current,
        suggestedMeters: result.elevationM,
        differenceMeters: difference,
        differsFromProvider: difference !== null && Math.abs(difference) > ELEVATION_DIFFERENCE_METERS,
      },
    };
  }

  private pointOf(village: { latitude: string | null; longitude: string | null }): Point | null {
    return village.latitude !== null && village.longitude !== null
      ? { latitude: Number(village.latitude), longitude: Number(village.longitude) }
      : null;
  }
}
