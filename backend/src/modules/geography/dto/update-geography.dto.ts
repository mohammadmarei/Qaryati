import { IsNumber, Max, Min, ValidateIf } from 'class-validator';
import {
  MAX_ELEVATION_METERS,
  MAX_LAND_AREA_DUNUMS,
  MIN_ELEVATION_METERS,
} from '../../village/village-rules';

const present = (_: unknown, v: unknown) => v !== null && v !== undefined;

/**
 * Body of `PATCH /villages/:villageId/geography`: the single-valued geographic facts of a village.
 * Send only what changes; `null` clears a value. Latitude and longitude are set or cleared together.
 * A new value replaces the old one; the old value stays in the audit log and the village goes back to review
 * (ADR-0008, decision 3).
 */
export class UpdateGeographyDto {
  @ValidateIf(present)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @ValidateIf(present)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @ValidateIf(present)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(MIN_ELEVATION_METERS)
  @Max(MAX_ELEVATION_METERS)
  elevationMeters?: number | null;

  @ValidateIf(present)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(MAX_LAND_AREA_DUNUMS)
  landAreaDunums?: number | null;
}
