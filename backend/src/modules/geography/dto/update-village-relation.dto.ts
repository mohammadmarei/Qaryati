import { IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { MAX_DISTANCE_KM } from '../geography-rules';

const present = (_: unknown, v: unknown) => v !== null && v !== undefined;

/**
 * Body of `PATCH /village-relations/:id`. Send only what changes; `null` clears a field.
 * The two villages of a relation cannot change: delete the relation and create a new one.
 * A relation that keeps a distance must keep a source.
 */
export class UpdateVillageRelationDto {
  @ValidateIf(present)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_DISTANCE_KM)
  distanceKm?: number | null;

  @ValidateIf(present)
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ValidateIf(present)
  @IsInt()
  @Min(1)
  sourceId?: number | null;
}
